import * as THREE from 'three';
import { FLOWERS_DATA } from '../data/flowersData';
import { EARTH_RADIUS } from './constants';
import { getArchetypeTileUV } from './flowerAtlas';

const CANDIDATE_COUNT = 52000;
const MIN_ANGULAR_DIST = 0.019; // Dense meadow carpet across R=11 globe (~36,000 flowers)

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

/**
 * Generates ~30,000 dense, Poisson-spaced, naturally mixed flower instances
 * across all 100 PDF varieties for a single-draw-call InstancedMesh.
 */
export function generateMixedFlowerInstances() {
  const rand = mulberry32(42026);
  const cellSize = MIN_ANGULAR_DIST;
  const grid = new Map();
  const minDistSq = MIN_ANGULAR_DIST * MIN_ANGULAR_DIST;

  const instances = [];
  const byFlowerId = Object.fromEntries(FLOWERS_DATA.map((f) => [f.id, []]));

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const up = new THREE.Vector3(0, 1, 0);
  const normal = new THREE.Vector3();
  const spinQuat = new THREE.Quaternion();
  const alignQuat = new THREE.Quaternion();
  const scaleVec = new THREE.Vector3();
  const posVec = new THREE.Vector3();

  for (let i = 0; i < CANDIDATE_COUNT; i++) {
    const y = 1 - ((i + rand() * 0.9) / CANDIDATE_COUNT) * 2;
    const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i + (rand() - 0.5) * 0.2;

    const nx = Math.cos(theta) * radiusAtY;
    const ny = y;
    const nz = Math.sin(theta) * radiusAtY;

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

    // Natural mixed variety selection across all 100 PDF flowers
    const mixWave =
      Math.sin(nx * 14.0 + nz * 11.0) * 0.5 +
      Math.cos(ny * 17.0 - nx * 9.0) * 0.5;
    const normalizedMix = (mixWave + 1) * 0.5;
    const jittered = (normalizedMix * 0.25 + rand() * 0.75) % 1;
    const varietyIdx = Math.floor(jittered * FLOWERS_DATA.length);
    const variety = FLOWERS_DATA[varietyIdx];

    normal.set(nx, ny, nz).normalize();
    posVec.copy(normal).multiplyScalar(EARTH_RADIUS - 0.012);

    alignQuat.setFromUnitVectors(up, normal);
    spinQuat.setFromAxisAngle(up, rand() * Math.PI * 2);
    alignQuat.multiply(spinQuat);

    // Multi-height blooms (0.75x to 1.48x) for lush layered depth
    const s = (0.75 + rand() * 0.62) * (variety.scale || 1.0);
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

  return { instances, byFlowerId };
}
