import * as THREE from 'three';
import { ARCHETYPE_IDS } from '../data/flowersData';

const TILE_SIZE = 512;
const GRID = 4;
const ATLAS_SIZE = TILE_SIZE * GRID; // 2048x2048

function drawStemAndLeaves(ctx, cx, baseY, topY, leafCount = 2) {
  ctx.save();
  // Rich tapered green stem
  const stemGrad = ctx.createLinearGradient(cx, baseY, cx, topY);
  stemGrad.addColorStop(0, '#164e2b');
  stemGrad.addColorStop(0.6, '#237a43');
  stemGrad.addColorStop(1, '#369c59');
  ctx.strokeStyle = stemGrad;
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, baseY);
  ctx.quadraticCurveTo(cx - 10, (baseY + topY) * 0.5, cx, topY);
  ctx.stroke();

  // Botanical pointed leaves with central vein
  for (let i = 0; i < leafCount; i++) {
    const dir = i % 2 === 0 ? -1 : 1;
    const ly = baseY - (baseY - topY) * (0.28 + i * 0.22);
    ctx.save();
    ctx.translate(cx, ly);
    ctx.rotate(dir * 0.68);
    const lg = ctx.createLinearGradient(0, 0, dir * 95, -55);
    lg.addColorStop(0, '#1e6b3a');
    lg.addColorStop(0.7, '#349e58');
    lg.addColorStop(1, '#68c978');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(dir * 52, -48, dir * 102, -32);
    ctx.quadraticCurveTo(dir * 56, 12, 0, 0);
    ctx.fill();

    ctx.strokeStyle = 'rgba(180, 245, 160, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(dir * 48, -18, dir * 92, -30);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawShadedPetal(ctx, len, wid, innerShade = '#b8b8c4', outerShade = '#ffffff') {
  const grad = ctx.createRadialGradient(0, len * 0.15, len * 0.05, 0, len * 0.55, len * 0.95);
  grad.addColorStop(0, innerShade);
  grad.addColorStop(0.45, '#ededf2');
  grad.addColorStop(0.88, outerShade);
  grad.addColorStop(1, '#ffffff');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-wid * 0.85, len * 0.28, -wid * 0.95, len * 0.85, 0, len);
  ctx.bezierCurveTo(wid * 0.95, len * 0.85, wid * 0.85, len * 0.28, 0, 0);
  ctx.fill();

  // Subtle botanical petal veins & rim highlight
  ctx.strokeStyle = 'rgba(140, 140, 155, 0.26)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, len * 0.08);
  ctx.lineTo(0, len * 0.86);
  ctx.moveTo(0, len * 0.22);
  ctx.quadraticCurveTo(-wid * 0.28, len * 0.5, -wid * 0.34, len * 0.78);
  ctx.moveTo(0, len * 0.22);
  ctx.quadraticCurveTo(wid * 0.28, len * 0.5, wid * 0.34, len * 0.78);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-wid * 0.55, len * 0.72);
  ctx.quadraticCurveTo(0, len * 1.03, wid * 0.55, len * 0.72);
  ctx.stroke();
}

function drawGoldenCenter(ctx, cx, cy, r, dark = false) {
  const g = ctx.createRadialGradient(cx - r * 0.2, cy - r * 0.2, r * 0.1, cx, cy, r);
  if (dark) {
    g.addColorStop(0, '#78350f');
    g.addColorStop(0.65, '#451a03');
    g.addColorStop(1, '#271002');
  } else {
    g.addColorStop(0, '#fef08a');
    g.addColorStop(0.55, '#f59e0b');
    g.addColorStop(1, '#b45309');
  }
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Pollen stipple dots
  ctx.fillStyle = dark ? 'rgba(251, 191, 36, 0.45)' : 'rgba(255, 255, 255, 0.65)';
  for (let i = 0; i < 18; i++) {
    const a = i * 2.39996;
    const dist = Math.sqrt(i / 18) * r * 0.78;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, r * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintTile(ctx, ox, oy, archetype) {
  ctx.save();
  ctx.translate(ox, oy);
  const cx = TILE_SIZE * 0.5;
  const bloomY = TILE_SIZE * 0.34;
  drawStemAndLeaves(ctx, cx, TILE_SIZE * 0.98, bloomY + 25, 2);

  ctx.translate(cx, bloomY);

  switch (archetype) {
    case 'rose': {
      // Multi-tiered velvety spiraling rose
      const rings = [
        { count: 9, len: 148, wid: 86, in: '#9898a8' },
        { count: 7, len: 112, wid: 70, in: '#a8a8b8' },
        { count: 5, len: 74, wid: 48, in: '#8e8e9e' },
      ];
      rings.forEach((r, ri) => {
        for (let i = 0; i < r.count; i++) {
          ctx.save();
          ctx.rotate((i / r.count) * Math.PI * 2 + ri * 0.45);
          drawShadedPetal(ctx, r.len, r.wid, r.in, '#ffffff');
          ctx.restore();
        }
      });
      break;
    }
    case 'peony': {
      // Lush ruffled peony / dahlia
      const rings = [
        { count: 14, len: 155, wid: 74, in: '#a4a4b4' },
        { count: 10, len: 116, wid: 58, in: '#b8b8c8' },
        { count: 7, len: 76, wid: 42, in: '#c8c8d4' },
      ];
      rings.forEach((r, ri) => {
        for (let i = 0; i < r.count; i++) {
          ctx.save();
          ctx.rotate((i / r.count) * Math.PI * 2 + ri * 0.3);
          drawShadedPetal(ctx, r.len, r.wid, r.in, '#ffffff');
          ctx.restore();
        }
      });
      drawGoldenCenter(ctx, 0, 0, 22, false);
      break;
    }
    case 'tulip': {
      // Sculpted upright overlapping tulip cup
      const angles = [-0.42, 0.42, -0.2, 0.2, 0];
      angles.forEach((a, idx) => {
        ctx.save();
        ctx.translate(0, 62);
        ctx.rotate(a + Math.PI);
        drawShadedPetal(ctx, 165 - idx * 4, 72, '#a8a8b8', '#ffffff');
        ctx.restore();
      });
      break;
    }
    case 'sunflower': {
      for (let i = 0; i < 22; i++) {
        ctx.save();
        ctx.rotate((i / 22) * Math.PI * 2);
        drawShadedPetal(ctx, 160, 32, '#c8c8d0', '#ffffff');
        ctx.restore();
      }
      drawGoldenCenter(ctx, 0, 0, 56, true);
      break;
    }
    case 'lotus': {
      for (let ri = 0; ri < 2; ri++) {
        const count = ri === 0 ? 10 : 7;
        const len = ri === 0 ? 156 : 114;
        for (let i = 0; i < count; i++) {
          ctx.save();
          ctx.rotate((i / count) * Math.PI * 2 + ri * 0.32);
          drawShadedPetal(ctx, len, 54, '#c0c0cc', '#ffffff');
          ctx.restore();
        }
      }
      drawGoldenCenter(ctx, 0, 0, 26, false);
      break;
    }
    case 'lily': {
      // 6 large star-lily petals + long stamens
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i / 6) * Math.PI * 2);
        drawShadedPetal(ctx, 166, 56, '#c6e8bc', '#ffffff');
        ctx.restore();
      }
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.26;
        ctx.strokeStyle = '#d9f99d';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * 62, Math.sin(a) * 62);
        ctx.stroke();
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 64, Math.sin(a) * 64, 7, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'daisy': {
      for (let i = 0; i < 18; i++) {
        ctx.save();
        ctx.rotate((i / 18) * Math.PI * 2);
        drawShadedPetal(ctx, 148, 28, '#d4d4dc', '#ffffff');
        ctx.restore();
      }
      drawGoldenCenter(ctx, 0, 0, 42, false);
      break;
    }
    case 'cosmos': {
      for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.rotate((i / 8) * Math.PI * 2);
        drawShadedPetal(ctx, 152, 74, '#a2a2b4', '#ffffff');
        ctx.restore();
      }
      drawGoldenCenter(ctx, 0, 0, 30, false);
      break;
    }
    case 'marigold': {
      // Dense ruffled pom-pom clusters
      for (let r = 0; r < 3; r++) {
        const count = 16 - r * 4;
        const len = 148 - r * 32;
        for (let i = 0; i < count; i++) {
          ctx.save();
          ctx.rotate((i / count) * Math.PI * 2 + r * 0.4);
          drawShadedPetal(ctx, len, 48, '#a0a0ae', '#ffffff');
          ctx.restore();
        }
      }
      break;
    }
    case 'lavender': {
      // Tall floral spike of stacked florets
      for (let row = 0; row < 11; row++) {
        const y = 95 - row * 22;
        const w = (1 - row / 13) * 44 + 14;
        for (let side = -1; side <= 1; side += 2) {
          ctx.save();
          ctx.translate(side * 12, y);
          ctx.rotate(side * 0.55 + Math.PI);
          drawShadedPetal(ctx, w, 24, '#b8b8c8', '#ffffff');
          ctx.restore();
        }
      }
      break;
    }
    case 'orchid': {
      const angles = [0, 1.15, -1.15, 2.35, -2.35];
      angles.forEach((a) => {
        ctx.save();
        ctx.rotate(a);
        drawShadedPetal(ctx, 146, 58, '#c2c2d0', '#ffffff');
        ctx.restore();
      });
      drawGoldenCenter(ctx, 0, 14, 24, false);
      break;
    }
    case 'jasmine': {
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i / 6) * Math.PI * 2);
        drawShadedPetal(ctx, 132, 34, '#d0d0dc', '#ffffff');
        ctx.restore();
      }
      drawGoldenCenter(ctx, 0, 0, 18, false);
      break;
    }
    case 'hibiscus': {
      for (let i = 0; i < 5; i++) {
        ctx.save();
        ctx.rotate((i / 5) * Math.PI * 2);
        drawShadedPetal(ctx, 158, 92, '#9696a6', '#ffffff');
        ctx.restore();
      }
      drawGoldenCenter(ctx, 0, 0, 24, false);
      break;
    }
    case 'morning_glory': {
      for (let i = 0; i < 5; i++) {
        ctx.save();
        ctx.rotate((i / 5) * Math.PI * 2);
        drawShadedPetal(ctx, 152, 86, '#a4a4b8', '#ffffff');
        ctx.restore();
      }
      drawGoldenCenter(ctx, 0, 0, 32, false);
      break;
    }
    case 'bluebell': {
      // Arching bells
      [-52, 0, 52].forEach((bx, idx) => {
        ctx.save();
        ctx.translate(bx, idx === 1 ? -40 : 10);
        ctx.rotate(bx * 0.008);
        for (let p = -1; p <= 1; p++) {
          ctx.save();
          ctx.rotate(p * 0.3);
          drawShadedPetal(ctx, 84, 34, '#b8b8ca', '#ffffff');
          ctx.restore();
        }
        ctx.restore();
      });
      break;
    }
    case 'shower_cluster':
    default: {
      // Cascading cluster of blossoms (Gulmohar / Amaltas / Bougainvillea)
      const offsets = [
        [0, -68], [-58, -28], [58, -28],
        [-38, 32], [38, 32], [0, 68],
      ];
      offsets.forEach(([bx, by]) => {
        ctx.save();
        ctx.translate(bx, by);
        for (let i = 0; i < 5; i++) {
          ctx.save();
          ctx.rotate((i / 5) * Math.PI * 2);
          drawShadedPetal(ctx, 64, 30, '#c0c0ce', '#ffffff');
          ctx.restore();
        }
        drawGoldenCenter(ctx, 0, 0, 11, false);
        ctx.restore();
      });
      break;
    }
  }

  ctx.restore();
}

let cachedAtlas = null;

/**
 * Generates and caches a 2048x2048 (4x4 grid of 512x512 tiles) botanical flower atlas.
 */
export function getFlowerAtlasTexture() {
  if (cachedAtlas) return cachedAtlas;

  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);

  ARCHETYPE_IDS.forEach((archetype, idx) => {
    const col = idx % GRID;
    const row = Math.floor(idx / GRID);
    paintTile(ctx, col * TILE_SIZE, row * TILE_SIZE, archetype);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  cachedAtlas = texture;
  return texture;
}

export function getArchetypeTileUV(archetype) {
  const idx = Math.max(0, ARCHETYPE_IDS.indexOf(archetype));
  const col = idx % GRID;
  const row = Math.floor(idx / GRID);
  // CanvasTexture flipY = true: row 0 is at top (v = 0.75..1.0)
  return [col / GRID, 1 - (row + 1) / GRID];
}
