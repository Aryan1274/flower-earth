import * as THREE from 'three';
import { EARTH_RADIUS } from './constants';

function hash3(x, y, z) {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function noise3D(x, y, z) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);

  const fx = smoothstep(x - ix);
  const fy = smoothstep(y - iy);
  const fz = smoothstep(z - iz);

  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);

  const nx00 = lerp(n000, n100, fx);
  const nx10 = lerp(n010, n110, fx);
  const nx01 = lerp(n001, n101, fx);
  const nx11 = lerp(n011, n111, fx);

  const nxy0 = lerp(nx00, nx10, fy);
  const nxy1 = lerp(nx01, nx11, fy);

  return lerp(nxy0, nxy1, fz);
}

function fbm3D(x, y, z, octaves = 4) {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1;
  for (let i = 0; i < octaves; i++) {
    value += amplitude * noise3D(x * frequency, y * frequency, z * frequency);
    frequency *= 2.05;
    amplitude *= 0.5;
  }
  return value;
}

export function getEarthElevation(nx, ny, nz) {
  return fbm3D(nx * 2.1 + 3.4, ny * 2.1 - 1.2, nz * 2.1 + 5.7, 5);
}

/**
 * Returns the displaced radius at unit normal (nx, ny, nz)
 * for gentle rolling hills and mountain-like meadow slopes.
 */
export function getSurfaceRadius(nx, ny, nz) {
  const elev = getEarthElevation(nx, ny, nz);
  return EARTH_RADIUS + (elev - 0.48) * 2.4;
}

/**
 * Generates a seamless all-land meadow Earth texture (no water/oceans):
 * rich dark soil undertones, lush emerald grass, and warm sunlit moss hills.
 */
export function createStylizedEarthTexture(width = 1024, height = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const imgData = ctx.createImageData(width, height);
  const data = imgData.data;

  for (let py = 0; py < height; py++) {
    const v = py / height;
    const phi = v * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);

    for (let px = 0; px < width; px++) {
      const u = px / width;
      const theta = u * Math.PI * 2;

      const nx = sinPhi * Math.cos(theta);
      const ny = cosPhi;
      const nz = sinPhi * Math.sin(theta);

      const macro = getEarthElevation(nx, ny, nz);
      const micro = fbm3D(nx * 9.5 + 1.1, ny * 9.5 - 2.3, nz * 9.5 + 4.2, 3);
      const soilPatch = fbm3D(nx * 5.2 - 3.0, ny * 5.2 + 2.1, nz * 5.2 - 1.5, 3);

      let r, g, b;

      // Rich soil base -> deep mossy green -> sunlit meadow green
      if (soilPatch < 0.36) {
        const t = soilPatch / 0.36;
        r = lerp(42, 48, t);
        g = lerp(34, 78, t);
        b = lerp(24, 34, t);
      } else {
        const lush = Math.min(1, Math.max(0, macro * 0.55 + micro * 0.45));
        r = lerp(34, 92, lush);
        g = lerp(96, 168, lush);
        b = lerp(38, 56, lush);
      }

      // Subtle warm golden-moss highlights on rolling hills
      if (macro > 0.62) {
        const hill = smoothstep(Math.min(1, (macro - 0.62) / 0.25)) * 0.42;
        r = lerp(r, 128, hill);
        g = lerp(g, 178, hill);
        b = lerp(b, 64, hill);
      }

      const idx = (py * width + px) * 4;
      data[idx] = Math.round(r);
      data[idx + 1] = Math.round(g);
      data[idx + 2] = Math.round(b);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}
