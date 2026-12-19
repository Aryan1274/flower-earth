import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const TILE_UV_SIZE = 0.25; // 4x4 grid

function createCrossPlane(width, height, rotY) {
  const geo = new THREE.PlaneGeometry(width, height, 1, 2);
  geo.translate(0, height * 0.5, 0);
  geo.rotateY(rotY);

  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * TILE_UV_SIZE, uv.getY(i) * TILE_UV_SIZE);
  }
  return geo.toNonIndexed();
}

function createTopBloomCap(width, yHeight) {
  // Horizontal bloom cap sampling only the flower head region of the tile
  const geo = new THREE.PlaneGeometry(width * 0.85, width * 0.85, 1, 1);
  geo.rotateX(-Math.PI * 0.5);
  geo.translate(0, yHeight, 0);

  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i) * TILE_UV_SIZE;
    // Upper 65% of the tile holds the bloom head
    const v = (0.34 + uv.getY(i) * 0.65) * TILE_UV_SIZE;
    uv.setXY(i, u, v);
  }
  return geo.toNonIndexed();
}

/**
 * Creates a lightweight 3D cross-cupped botanical flower geometry
 * (2 crossed vertical cards + 1 top bloom cap = 18 triangles total).
 */
export function createBotanicalCrossGeometry() {
  const width = 0.42;
  const height = 0.52;

  const p1 = createCrossPlane(width, height, 0);
  const p2 = createCrossPlane(width, height, Math.PI * 0.5);
  const cap = createTopBloomCap(width, height * 0.68);

  const merged = mergeGeometries([p1, p2, cap], false);
  merged.computeVertexNormals();
  return merged;
}
