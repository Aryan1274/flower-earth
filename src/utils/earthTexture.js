import * as THREE from 'three';

// Deterministic 3D value noise for seamless spherical continents
function hash3(x, y, z) {
  let n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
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
 * Generates a stylized equirectangular Earth texture with lush meadows,
 * gentle hills, beaches, and deep oceans — seamless across the sphere.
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
    const phi = v * Math.PI; // 0 (north pole) -> PI (south pole)
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);

    for (let px = 0; px < width; px++) {
      const u = px / width;
      const theta = u * Math.PI * 2;

      const nx = sinPhi * Math.cos(theta);
      const ny = cosPhi;
      const nz = sinPhi * Math.sin(theta);

      const elevation = getEarthElevation(nx, ny, nz);
      const detail = fbm3D(nx * 6.5, ny * 6.5, nz * 6.5, 3);

      let r, g, b;
      const seaLevel = 0.48;

      if (elevation < seaLevel) {
        // Stylized ocean gradient
        const depth = Math.max(0, (seaLevel - elevation) / seaLevel);
        r = lerp(38, 12, depth);
        g = lerp(145, 55, depth);
        b = lerp(215, 138, depth);
      } else if (elevation < seaLevel + 0.03) {
        // Soft coastal shallow / sandy rim
        const t = (elevation - seaLevel) / 0.03;
        r = lerp(64, 188, t);
        g = lerp(185, 206, t);
        b = lerp(210, 140, t);
      } else {
        // Lush flower-ready meadowlands
        const landHeight = Math.min(1, (elevation - seaLevel) / (1 - seaLevel));
        const lush = detail * 0.4 + landHeight * 0.6;
        r = lerp(52, 112, lush);
        g = lerp(158, 205, lush);
        b = lerp(74, 92, lush);
      }

      // Subtle polar frost tint at very high latitudes
      const polar = Math.max(0, (Math.abs(ny) - 0.88) / 0.12);
      if (polar > 0) {
        const p = smoothstep(polar) * 0.7;
        r = lerp(r, 225, p);
        g = lerp(g, 240, p);
        b = lerp(b, 250, p);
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
