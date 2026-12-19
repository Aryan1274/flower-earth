import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const STEM_GREEN = '#2b7a4b';
const LEAF_GREEN = '#38a169';

/**
 * Normalizes a geometry part: non-indexed, normals present, no uv,
 * vertex color + aPetalMask (1.0 for tintable petals, 0.0 for stem/leaves/center).
 */
function prepPart(geo, hexColor, petalMask = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (g.hasAttribute('uv')) g.deleteAttribute('uv');
  g.computeVertexNormals();

  const count = g.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  const mask = new Float32Array(count);
  const c = new THREE.Color(hexColor);

  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    mask[i] = petalMask;
  }

  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('aPetalMask', new THREE.BufferAttribute(mask, 1));
  return g;
}

/**
 * Builds a realistic sculpted, cupped, tapered 3D petal extending along +Z
 * with base-to-tip shading so each petal looks lush and organic.
 */
function createSculptedPetal({
  length = 0.055,
  width = 0.032,
  arch = 0.014,
  cup = 0.008,
  tipPinch = 0.25,
  baseShade = '#d6d6dc',
  tipShade = '#ffffff',
} = {}) {
  const uSegs = 2; // left, center, right
  const vSegs = 3; // base -> tip

  const baseC = new THREE.Color(baseShade);
  const tipC = new THREE.Color(tipShade);
  const grid = [];

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs;
    // Tapered petal silhouette: narrow base -> wide belly -> tapered/rounded tip
    const profile =
      Math.sin(Math.pow(v, 0.72) * Math.PI) * (1 - tipPinch * v * 0.45) +
      0.12 * (1 - v);
    const halfW = width * 0.5 * Math.max(0.06, profile);
    const z = v * length;
    const archY = Math.sin(v * Math.PI * 0.85) * arch - v * v * arch * 0.35;
    const col = new THREE.Color().lerpColors(baseC, tipC, v);

    const row = [];
    for (let iu = 0; iu <= uSegs; iu++) {
      const u = (iu / uSegs) * 2 - 1; // -1 .. +1
      const x = u * halfW;
      const cupY = u * u * cup * Math.sin(v * Math.PI);
      row.push({ pos: [x, archY + cupY, z], col });
    }
    grid.push(row);
  }

  const positions = [];
  const colors = [];
  const mask = [];

  const pushTri = (a, b, c) => {
    positions.push(...a.pos, ...b.pos, ...c.pos);
    colors.push(
      a.col.r, a.col.g, a.col.b,
      b.col.r, b.col.g, b.col.b,
      c.col.r, c.col.g, c.col.b
    );
    mask.push(1, 1, 1);
  };

  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const p00 = grid[iv][iu];
      const p10 = grid[iv][iu + 1];
      const p01 = grid[iv + 1][iu];
      const p11 = grid[iv + 1][iu + 1];
      pushTri(p00, p10, p11);
      pushTri(p00, p11, p01);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('aPetalMask', new THREE.Float32BufferAttribute(mask, 1));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Standard stem with 2 opposite sculpted leaves.
 */
function createStemAndLeaves(height = 0.16, radius = 0.008) {
  const parts = [];

  const stem = new THREE.CylinderGeometry(radius * 0.78, radius, height, 5);
  stem.translate(0, height * 0.5, 0);
  parts.push(prepPart(stem, STEM_GREEN, 0));

  for (let i = 0; i < 2; i++) {
    const leaf = new THREE.ConeGeometry(0.018, 0.052, 4);
    leaf.scale(1.15, 1, 0.25);
    leaf.rotateX(Math.PI * 0.36);
    leaf.translate(0, height * (0.32 + i * 0.22), 0.024);
    leaf.rotateY(i * Math.PI + 0.6);
    parts.push(prepPart(leaf, LEAF_GREEN, 0));
  }

  return parts;
}

function buildRose() {
  const h = 0.16;
  const parts = createStemAndLeaves(h, 0.008);

  // Tight inner bud
  const bud = new THREE.SphereGeometry(0.016, 6, 5);
  bud.scale(0.95, 1.3, 0.95);
  bud.translate(0, h + 0.015, 0);
  parts.push(prepPart(bud, '#c8c8d0', 1));

  // 3 spiraling tiers of cupped rose petals
  const tiers = [
    { count: 5, len: 0.032, wid: 0.028, tilt: -0.95, r: 0.008, y: h + 0.01 },
    { count: 7, len: 0.044, wid: 0.036, tilt: -0.62, r: 0.012, y: h + 0.008 },
    { count: 8, len: 0.052, wid: 0.042, tilt: -0.28, r: 0.016, y: h + 0.006 },
  ];

  tiers.forEach((t, tIdx) => {
    for (let i = 0; i < t.count; i++) {
      const angle = (i / t.count) * Math.PI * 2 + tIdx * 0.48;
      const p = createSculptedPetal({
        length: t.len,
        width: t.wid,
        arch: 0.014,
        cup: 0.012,
        baseShade: '#b8b8c4',
        tipShade: '#ffffff',
      });
      p.rotateX(t.tilt);
      p.translate(0, t.y, t.r);
      p.rotateY(angle);
      parts.push(p);
    }
  });

  return mergeGeometries(parts, false);
}

function buildPeony() {
  const h = 0.16;
  const parts = createStemAndLeaves(h, 0.009);

  // Golden center peek
  const center = new THREE.SphereGeometry(0.014, 6, 5);
  center.translate(0, h + 0.018, 0);
  parts.push(prepPart(center, '#fde047', 0));

  // Lush layered peony/dahlia ruffled petals
  const tiers = [
    { count: 6, len: 0.035, wid: 0.03, tilt: -0.9, r: 0.008, y: h + 0.014 },
    { count: 9, len: 0.048, wid: 0.038, tilt: -0.5, r: 0.014, y: h + 0.01 },
    { count: 11, len: 0.058, wid: 0.042, tilt: -0.15, r: 0.018, y: h + 0.006 },
  ];

  tiers.forEach((t, tIdx) => {
    for (let i = 0; i < t.count; i++) {
      const angle = (i / t.count) * Math.PI * 2 + tIdx * 0.35;
      const p = createSculptedPetal({
        length: t.len,
        width: t.wid,
        arch: 0.016,
        cup: 0.01,
        baseShade: '#c4c4d0',
        tipShade: '#ffffff',
      });
      p.rotateX(t.tilt);
      p.translate(0, t.y, t.r);
      p.rotateY(angle);
      parts.push(p);
    }
  });

  return mergeGeometries(parts, false);
}

function buildTulip() {
  const h = 0.17;
  const parts = createStemAndLeaves(h, 0.008);

  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const p = createSculptedPetal({
      length: 0.058,
      width: 0.036,
      arch: 0.016,
      cup: 0.014,
      tipPinch: 0.35,
      baseShade: '#c8c8d4',
      tipShade: '#ffffff',
    });
    p.rotateX(-1.12);
    p.translate(0, h + 0.004, 0.01 + (i % 2) * 0.004);
    p.rotateY(angle);
    parts.push(p);
  }

  return mergeGeometries(parts, false);
}

function buildSunflower() {
  const h = 0.22;
  const parts = createStemAndLeaves(h, 0.01);

  const disc = new THREE.CylinderGeometry(0.038, 0.034, 0.014, 10);
  disc.rotateX(0.35);
  disc.translate(0, h + 0.008, 0);
  parts.push(prepPart(disc, '#451a03', 0));

  const petalCount = 18;
  for (let i = 0; i < petalCount; i++) {
    const angle = (i / petalCount) * Math.PI * 2;
    const p = createSculptedPetal({
      length: 0.054,
      width: 0.018,
      arch: 0.006,
      cup: 0.004,
      tipPinch: 0.7,
      baseShade: '#d4d4d8',
      tipShade: '#ffffff',
    });
    p.translate(0, 0, 0.028);
    p.rotateY(angle);
    p.rotateX(0.35);
    p.translate(0, h + 0.008, 0);
    parts.push(p);
  }

  return mergeGeometries(parts, false);
}

function buildLotus() {
  const h = 0.12;
  const parts = createStemAndLeaves(h, 0.008);

  const center = new THREE.ConeGeometry(0.018, 0.02, 7);
  center.rotateX(Math.PI);
  center.translate(0, h + 0.014, 0);
  parts.push(prepPart(center, '#fde047', 0));

  const tiers = [
    { count: 6, tilt: -0.78, len: 0.048, wid: 0.028, r: 0.012, y: h + 0.012 },
    { count: 8, tilt: -0.35, len: 0.06, wid: 0.032, r: 0.018, y: h + 0.008 },
  ];

  tiers.forEach((t, tIdx) => {
    for (let i = 0; i < t.count; i++) {
      const angle = (i / t.count) * Math.PI * 2 + tIdx * 0.35;
      const p = createSculptedPetal({
        length: t.len,
        width: t.wid,
        arch: 0.012,
        cup: 0.01,
        tipPinch: 0.6,
        baseShade: '#d4d4dc',
        tipShade: '#ffffff',
      });
      p.rotateX(t.tilt);
      p.translate(0, t.y, t.r);
      p.rotateY(angle);
      parts.push(p);
    }
  });

  return mergeGeometries(parts, false);
}

function buildLily() {
  const h = 0.19;
  const parts = createStemAndLeaves(h, 0.009);

  // 6 large recurved star-lily petals
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const p = createSculptedPetal({
      length: 0.072,
      width: 0.032,
      arch: 0.02,
      cup: 0.008,
      tipPinch: 0.65,
      baseShade: '#d6f5c8',
      tipShade: '#ffffff',
    });
    p.rotateX(-0.42);
    p.translate(0, h + 0.008, 0.008);
    p.rotateY(angle);
    parts.push(p);
  }

  // Prominent golden-tipped stamens
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + 0.4;
    const anther = new THREE.SphereGeometry(0.006, 4, 4);
    anther.translate(Math.cos(angle) * 0.014, h + 0.035, Math.sin(angle) * 0.014);
    parts.push(prepPart(anther, '#f59e0b', 0));
  }

  return mergeGeometries(parts, false);
}

function buildDaisy() {
  const h = 0.14;
  const parts = createStemAndLeaves(h, 0.007);

  const center = new THREE.SphereGeometry(0.02, 7, 5);
  center.scale(1, 0.55, 1);
  center.translate(0, h + 0.006, 0);
  parts.push(prepPart(center, '#eab308', 0));

  const petalCount = 14;
  for (let i = 0; i < petalCount; i++) {
    const angle = (i / petalCount) * Math.PI * 2;
    const p = createSculptedPetal({
      length: 0.045,
      width: 0.015,
      arch: 0.005,
      cup: 0.003,
      tipPinch: 0.45,
      baseShade: '#dcdce2',
      tipShade: '#ffffff',
    });
    p.translate(0, h + 0.005, 0.016);
    p.rotateY(angle);
    parts.push(p);
  }

  return mergeGeometries(parts, false);
}

function buildCosmos() {
  const h = 0.18;
  const parts = createStemAndLeaves(h, 0.006);

  const center = new THREE.SphereGeometry(0.016, 6, 5);
  center.scale(1, 0.5, 1);
  center.translate(0, h + 0.006, 0);
  parts.push(prepPart(center, '#facc15', 0));

  // 8 wide fan-shaped cosmos/anemone/poppy petals
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const p = createSculptedPetal({
      length: 0.052,
      width: 0.034,
      arch: 0.008,
      cup: 0.006,
      tipPinch: 0.15,
      baseShade: '#bdbdc8',
      tipShade: '#ffffff',
    });
    p.rotateX(-0.18);
    p.translate(0, h + 0.005, 0.01);
    p.rotateY(angle);
    parts.push(p);
  }

  return mergeGeometries(parts, false);
}

function buildMarigold() {
  const h = 0.15;
  const parts = createStemAndLeaves(h, 0.008);

  const layers = [
    { count: 10, r: 0.028, y: h + 0.008, s: 0.017 },
    { count: 7, r: 0.018, y: h + 0.022, s: 0.016 },
    { count: 3, r: 0.008, y: h + 0.031, s: 0.015 },
  ];

  layers.forEach((layer, lIdx) => {
    for (let i = 0; i < layer.count; i++) {
      const angle = (i / layer.count) * Math.PI * 2 + lIdx * 0.5;
      const puff = new THREE.DodecahedronGeometry(layer.s, 0);
      puff.scale(1.15, 0.85, 1.15);
      puff.translate(
        Math.cos(angle) * layer.r,
        layer.y,
        Math.sin(angle) * layer.r
      );
      parts.push(prepPart(puff, lIdx === 0 ? '#d4d4d8' : '#ffffff', 1));
    }
  });

  return mergeGeometries(parts, false);
}

function buildLavender() {
  const h = 0.22;
  const parts = createStemAndLeaves(h, 0.006);

  for (let row = 0; row < 7; row++) {
    const y = h - 0.07 + row * 0.014;
    const florets = row === 6 ? 2 : 4;
    for (let i = 0; i < florets; i++) {
      const angle = (i / florets) * Math.PI * 2 + row * 0.6;
      const floret = new THREE.SphereGeometry(0.011, 5, 4);
      floret.scale(0.85, 1.25, 0.85);
      floret.translate(Math.cos(angle) * 0.011, y, Math.sin(angle) * 0.011);
      parts.push(prepPart(floret, row % 2 === 0 ? '#e4e4ec' : '#ffffff', 1));
    }
  }

  return mergeGeometries(parts, false);
}

function buildOrchid() {
  const h = 0.17;
  const parts = createStemAndLeaves(h, 0.007);

  const petalAngles = [0, 1.15, -1.15, 2.35, -2.35];
  petalAngles.forEach((a, idx) => {
    const petal = new THREE.SphereGeometry(0.024, 5, 5);
    petal.scale(idx === 0 ? 0.75 : 0.92, 1.35, 0.22);
    petal.rotateZ(a);
    petal.translate(0, h + 0.015, 0);
    parts.push(prepPart(petal, idx % 2 === 0 ? '#e4e4ec' : '#ffffff', 1));
  });

  const lip = new THREE.SphereGeometry(0.015, 6, 5);
  lip.scale(1.1, 0.85, 0.9);
  lip.translate(0, h + 0.006, 0.016);
  parts.push(prepPart(lip, '#facc15', 0));

  return mergeGeometries(parts, false);
}

function buildJasmine() {
  const h = 0.14;
  const parts = createStemAndLeaves(h, 0.006);

  const center = new THREE.SphereGeometry(0.009, 5, 4);
  center.translate(0, h + 0.008, 0);
  parts.push(prepPart(center, '#fde047', 0));

  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const p = createSculptedPetal({
      length: 0.038,
      width: 0.016,
      arch: 0.008,
      cup: 0.004,
      tipPinch: 0.65,
      baseShade: '#e4e4ec',
      tipShade: '#ffffff',
    });
    p.rotateX(-0.12);
    p.translate(0, h + 0.007, 0.006);
    p.rotateY(angle);
    parts.push(p);
  }

  return mergeGeometries(parts, false);
}

function buildHibiscus() {
  const h = 0.16;
  const parts = createStemAndLeaves(h, 0.008);

  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const p = createSculptedPetal({
      length: 0.056,
      width: 0.04,
      arch: 0.012,
      cup: 0.008,
      tipPinch: 0.2,
      baseShade: '#b4b4c0',
      tipShade: '#ffffff',
    });
    p.rotateX(-0.28);
    p.translate(0, h + 0.008, 0.008);
    p.rotateY(angle);
    parts.push(p);
  }

  const stamen = new THREE.CylinderGeometry(0.003, 0.004, 0.048, 5);
  stamen.translate(0, h + 0.032, 0);
  parts.push(prepPart(stamen, '#fda4af', 0));

  const tip = new THREE.SphereGeometry(0.008, 5, 4);
  tip.translate(0, h + 0.056, 0);
  parts.push(prepPart(tip, '#facc15', 0));

  return mergeGeometries(parts, false);
}

function buildMorningGlory() {
  const h = 0.15;
  const parts = createStemAndLeaves(h, 0.007);

  // Flared trumpet bell
  const bell = new THREE.ConeGeometry(0.044, 0.052, 8, 1, true);
  bell.rotateX(Math.PI);
  bell.translate(0, h + 0.022, 0);
  parts.push(prepPart(bell, '#ffffff', 1));

  const throat = new THREE.SphereGeometry(0.013, 6, 4);
  throat.translate(0, h + 0.016, 0);
  parts.push(prepPart(throat, '#fef08a', 0));

  return mergeGeometries(parts, false);
}

function buildBluebell() {
  const h = 0.17;
  const parts = createStemAndLeaves(h, 0.006);

  const bells = [
    { y: h - 0.008, x: 0.022, rot: 0.5 },
    { y: h - 0.032, x: -0.02, rot: -0.45 },
    { y: h + 0.01, x: 0.008, rot: 0.25 },
  ];

  bells.forEach((b, idx) => {
    const bell = new THREE.ConeGeometry(0.018, 0.032, 6, 1, false);
    bell.rotateZ(b.rot);
    bell.translate(b.x, b.y, idx === 1 ? 0.01 : -0.006);
    parts.push(prepPart(bell, idx % 2 === 0 ? '#e4e4ec' : '#ffffff', 1));
  });

  return mergeGeometries(parts, false);
}

function buildShowerCluster() {
  const h = 0.2;
  const parts = createStemAndLeaves(h, 0.008);

  // Lush raceme / cluster of 7 blossoms (Gulmohar, Amaltas, Bougainvillea, Ashoka)
  for (let i = 0; i < 7; i++) {
    const angle = i * 2.1;
    const y = h - 0.04 + (i / 7) * 0.065;
    const r = 0.014 + (i % 3) * 0.008;
    const puff = new THREE.DodecahedronGeometry(0.017, 0);
    puff.scale(1.1, 0.9, 1.1);
    puff.translate(Math.cos(angle) * r, y, Math.sin(angle) * r);
    parts.push(prepPart(puff, i % 2 === 0 ? '#e8e8f0' : '#ffffff', 1));
  }

  return mergeGeometries(parts, false);
}

const BUILDERS = {
  rose: buildRose,
  peony: buildPeony,
  tulip: buildTulip,
  sunflower: buildSunflower,
  lotus: buildLotus,
  lily: buildLily,
  daisy: buildDaisy,
  cosmos: buildCosmos,
  marigold: buildMarigold,
  lavender: buildLavender,
  orchid: buildOrchid,
  jasmine: buildJasmine,
  hibiscus: buildHibiscus,
  morning_glory: buildMorningGlory,
  bluebell: buildBluebell,
  shower_cluster: buildShowerCluster,
};

/**
 * Generates and caches high-detail BufferGeometries for the 16 botanical archetypes.
 * @returns {Record<string, THREE.BufferGeometry>}
 */
export function generateAllFlowerGeometries() {
  const geometries = {};
  for (const [id, buildFn] of Object.entries(BUILDERS)) {
    geometries[id] = buildFn();
  }
  return geometries;
}
