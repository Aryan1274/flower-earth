import * as THREE from 'three';
import { FLOWERS_DATA } from '../data/flowersData';
import { EARTH_RADIUS } from './constants';
import { getEarthElevation } from './earthTexture';

const CANDIDATE_COUNT = 13500;
const MIN_ANGULAR_DIST = 0.052; // Poisson-like minimum spacing on unit sphere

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
 * Generates deterministic, Poisson-spaced, naturally mixed flower transforms
 * across Earth's continents.
 */
export function generateMixedFlowerInstances() {
  const rand = mulberry32(42026);
  const cellSize = MIN_ANGULAR_DIST;
  const grid = new Map();
  const minDistSq = MIN_ANGULAR_DIST * MIN_ANGULAR_DIST;

  const buckets = Object.fromEntries(FLOWERS_DATA.map((f) => [f.id, []]));
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const up = new THREE.Vector3(0, 1, 0);
  const normal = new THREE.Vector3();
  const spinQuat = new THREE.Quaternion();
  const alignQuat = new THREE.Quaternion();
  const scaleVec = new THREE.Vector3();
  const posVec = new THREE.Vector3();

  for (let i = 0; i < CANDIDATE_COUNT; i++) {
    const y = 1 - ((i + rand() * 0.85) / CANDIDATE_COUNT) * 2;
    const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i + (rand() - 0.5) * 0.15;

    const nx = Math.cos(theta) * radiusAtY;
    const ny = y;
    const nz = Math.sin(theta) * radiusAtY;

    if (Math.abs(ny) > 0.9) continue;
    const elevation = getEarthElevation(nx, ny, nz);
    if (elevation < 0.488) continue;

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
    const jittered = (normalizedMix * 0.35 + rand() * 0.65) % 1;
    const varietyIdx = Math.floor(jittered * FLOWERS_DATA.length);
    const variety = FLOWERS_DATA[varietyIdx];

    normal.set(nx, ny, nz).normalize();
    posVec.copy(normal).multiplyScalar(EARTH_RADIUS - 0.008);

    alignQuat.setFromUnitVectors(up, normal);
    spinQuat.setFromAxisAngle(up, rand() * Math.PI * 2);
    alignQuat.multiply(spinQuat);

    const s = 0.85 + rand() * 0.38;
    scaleVec.set(s, s, s);

    const matrix = new THREE.Matrix4().compose(posVec, alignQuat, scaleVec);
    buckets[variety.id].push(matrix);
  }

  return buckets;
}
