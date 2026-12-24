import * as THREE from 'three';
import { FLOWERS_DATA } from '../data/flowersData';
import { FRIENDS_DATA } from '../data/friendsData';
import { QUALITY } from './deviceTier';
import { getSurfaceRadius } from './earthTexture';
import { getArchetypeTileUV } from './flowerAtlas';

const CANDIDATE_COUNT = QUALITY.globeFlowerCandidates;
const MIN_ANGULAR_DIST = QUALITY.isMobile ? 0.028 : 0.021; // Adaptive density for mobile 4GB RAM
const FRIEND_CLEARING_COS = Math.cos(0.055); // ~1.2 units clear grassy radius around dedicated flowers

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Well-separated deterministic unit normals for dedicated friend flowers
const FRIEND_ANCHOR_DIRS = [
  new THREE.Vector3(0.45, 0.35, 0.82).normalize(),
  new THREE.Vector3(-0.62, 0.28, 0.73).normalize(),
  new THREE.Vector3(0.72, -0.32, -0.61).normalize(),
  new THREE.Vector3(-0.38, 0.68, -0.62).normalize(),
  new THREE.Vector3(0.18, -0.75, 0.63).normalize(),
  new THREE.Vector3(-0.78, -0.22, -0.58).normalize(),
];

export function getFriendClearingNormals() {
  const flowerFriends = FRIENDS_DATA.filter((f) => f.type !== 'bouquet');
  return flowerFriends.map((_, i) => FRIEND_ANCHOR_DIRS[i % FRIEND_ANCHOR_DIRS.length]);
}

/**
 * Generates ~36,000 dense, Poisson-spaced, naturally mixed flower instances
 * across all 100 PDF varieties, with grassy clearings around dedicated friend flowers.
 */
export function generateMixedFlowerInstances() {
  const rand = mulberry32(42026);
  const cellSize = MIN_ANGULAR_DIST;
  const grid = new Map();
  const minDistSq = MIN_ANGULAR_DIST * MIN_ANGULAR_DIST;

  const instances = [];
  const byFlowerId = Object.fromEntries(FLOWERS_DATA.map((f) => [f.id, []]));
  const byFriendName = {};

  const up = new THREE.Vector3(0, 1, 0);
  const normal = new THREE.Vector3();
  const spinQuat = new THREE.Quaternion();
  const alignQuat = new THREE.Quaternion();
  const scaleVec = new THREE.Vector3();
  const posVec = new THREE.Vector3();

  // 1. Place each regular friend's dedicated flower in its own grassy clearing first
  const flowerFriends = FRIENDS_DATA.filter((f) => f.type !== 'bouquet');
  const clearingNormals = [];

  flowerFriends.forEach((friend, idx) => {
    const flowerMeta =
      FLOWERS_DATA.find(
        (fl) => fl.name.toLowerCase() === friend.flower.trim().toLowerCase()
      ) || FLOWERS_DATA[0];

    const dir = FRIEND_ANCHOR_DIRS[idx % FRIEND_ANCHOR_DIRS.length].clone();
    clearingNormals.push(dir);

    const surfaceR = getSurfaceRadius(dir.x, dir.y, dir.z);
    posVec.copy(dir).multiplyScalar(surfaceR - 0.015);
    alignQuat.setFromUnitVectors(up, dir);
    spinQuat.setFromAxisAngle(up, idx * 1.1);
    alignQuat.multiply(spinQuat);

    // Slightly prouder scale so the dedicated flower stands clearly in the clearing
    const s = 1.65 * (flowerMeta.scale || 1.0);
    scaleVec.set(s, s * 1.12, s);

    const matrix = new THREE.Matrix4().compose(posVec, alignQuat, scaleVec);
    const tileUV = getArchetypeTileUV(flowerMeta.archetype);
    const index = instances.length;

    instances.push({
      matrix,
      flowerId: flowerMeta.id,
      color: new THREE.Color(flowerMeta.color),
      tileUV,
    });

    byFlowerId[flowerMeta.id].push({ index, matrix });
    byFriendName[friend.name.toLowerCase()] = {
      index,
      matrix,
      flowerMeta,
      normal: dir,
      pos: posVec.clone(),
    };
  });

  // 2. Scatter all 100 flower varieties densely everywhere else (thinning near friend clearings)
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < CANDIDATE_COUNT; i++) {
    const y = 1 - ((i + rand() * 0.9) / CANDIDATE_COUNT) * 2;
    const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i + (rand() - 0.5) * 0.2;

    const nx = Math.cos(theta) * radiusAtY;
    const ny = y;
    const nz = Math.sin(theta) * radiusAtY;

    // 100% clear grassy space around dedicated friend flowers (zero extra flowers in radius)
    let inClearing = false;
    for (let c = 0; c < clearingNormals.length; c++) {
      const cn = clearingNormals[c];
      const dot = nx * cn.x + ny * cn.y + nz * cn.z;
      if (dot > FRIEND_CLEARING_COS) {
        inClearing = true;
        break;
      }
    }
    if (inClearing) continue;

    const gx = Math.floor(nx / cellSize);
    const gy = Math.floor(ny / cellSize);
    const gz = Math.floor(nz / cellSize);

    let tooClose = false;
    for (let dx = -1; dx <= 1 && !tooClose; dx++) {
      for (let dy = -1; dy <= 1 && !tooClose; dy++) {
        for (let dz = -1; dz <= 1 && !tooClose; dz++) {
          const key = `${gx + dx},${gy + dy},${gz + dz}`;
          const neighbors = grid.get(key);
          if (!neighbors) continue;
          for (let j = 0; j < neighbors.length; j++) {
            const p = neighbors[j];
            const ddx = nx - p[0];
            const ddy = ny - p[1];
            const ddz = nz - p[2];
            if (ddx * ddx + ddy * ddy + ddz * ddz < minDistSq) {
              tooClose = true;
              break;
            }
          }
        }
      }
    }
    if (tooClose) continue;

    const key = `${gx},${gy},${gz}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push([nx, ny, nz]);

    const mixWave =
      Math.sin(nx * 14.0 + nz * 11.0) * 0.5 +
      Math.cos(ny * 17.0 - nx * 9.0) * 0.5;
    const normalizedMix = (mixWave + 1) * 0.5;
    const jittered = (normalizedMix * 0.25 + rand() * 0.75) % 1;
    const varietyIdx = Math.floor(jittered * FLOWERS_DATA.length);
    const variety = FLOWERS_DATA[varietyIdx];

    normal.set(nx, ny, nz).normalize();
    const surfaceR = getSurfaceRadius(nx, ny, nz);
    posVec.copy(normal).multiplyScalar(surfaceR - 0.015);

    alignQuat.setFromUnitVectors(up, normal);
    spinQuat.setFromAxisAngle(up, rand() * Math.PI * 2);
    alignQuat.multiply(spinQuat);

    const sizeBoost = QUALITY.isMobile ? 1.15 : 1.0;
    const s = (1.05 + rand() * 0.65) * (variety.scale || 1.0) * sizeBoost;
    scaleVec.set(s, s * (0.9 + rand() * 0.25), s);

    const matrix = new THREE.Matrix4().compose(posVec, alignQuat, scaleVec);
    const tileUV = getArchetypeTileUV(variety.archetype);
    const index = instances.length;

    instances.push({
      matrix,
      flowerId: variety.id,
      color: new THREE.Color(variety.color),
      tileUV,
    });

    byFlowerId[variety.id].push({
      index,
      matrix,
    });
  }

  return { instances, byFlowerId, byFriendName };
}
