import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const STEM_GREEN = '#2f855a';
const LEAF_GREEN = '#38a169';

/**
 * Normalizes a geometry part (non-indexed, normals present, no uv, vertex color attached).
 */
function prepPart(geo, hexColor) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (g.hasAttribute('uv')) {
    g.deleteAttribute('uv');
  }
  g.computeVertexNormals();

  const count = g.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color(hexColor);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/**
 * Creates a standard upright stem with two small opposite leaves.
 */
function createStemAndLeaves(height = 0.14, radius = 0.008) {
  const parts = [];

  const stem = new THREE.CylinderGeometry(radius * 0.8, radius, height, 5);
  stem.translate(0, height * 0.5, 0);
  parts.push(prepPart(stem, STEM_GREEN));

  for (let i = 0; i < 2; i++) {
    const leaf = new THREE.SphereGeometry(0.022, 5, 4);
    leaf.scale(1.6, 0.28, 0.7);
    leaf.rotateZ(0.45);
    leaf.translate(0.024, height * (0.35 + i * 0.18), 0);
    leaf.rotateY(i * Math.PI + 0.5);
    parts.push(prepPart(leaf, LEAF_GREEN));
  }

  return parts;
}

function buildRose() {
  const h = 0.15;
  const parts = createStemAndLeaves(h, 0.008);

  // Inner bud
  const bud = new THREE.SphereGeometry(0.018, 6, 5);
  bud.scale(1, 1.25, 1);
  bud.translate(0, h + 0.015, 0);
  parts.push(prepPart(bud, '#9f1239'));

  // 2 concentric rings of cupped spiraling petals
  const rings = [
    { count: 5, radius: 0.02, tilt: 0.45, size: 0.024, color: '#be123c', y: h + 0.016 },
    { count: 7, radius: 0.032, tilt: 0.85, size: 0.03, color: '#e11d48', y: h + 0.012 },
  ];

  rings.forEach((ring, rIdx) => {
    for (let i = 0; i < ring.count; i++) {
      const angle = (i / ring.count) * Math.PI * 2 + rIdx * 0.4;
      const petal = new THREE.SphereGeometry(ring.size, 6, 5);
      petal.scale(0.95, 1.2, 0.28);
      petal.rotateX(ring.tilt);
      petal.translate(0, ring.y, ring.radius);
      petal.rotateY(angle);
      parts.push(prepPart(petal, ring.color));
    }
  });

  return mergeGeometries(parts, false);
}

function buildTulip() {
  const h = 0.16;
  const parts = createStemAndLeaves(h, 0.008);

  // 6 upright cup-shaped petals
  const petalColors = ['#fb7185', '#f43f5e'];
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const petal = new THREE.SphereGeometry(0.028, 6, 6);
    petal.scale(0.75, 1.45, 0.28);
    petal.rotateX(0.22);
    petal.translate(0, h + 0.026, 0.016 + (i % 2) * 0.004);
    petal.rotateY(angle);
    parts.push(prepPart(petal, petalColors[i % 2]));
  }

  return mergeGeometries(parts, false);
}

function buildSunflower() {
  const h = 0.2;
  const parts = createStemAndLeaves(h, 0.01);

  // Dark seeded disc
  const disc = new THREE.CylinderGeometry(0.038, 0.034, 0.014, 10);
  disc.rotateX(0.35);
  disc.translate(0, h + 0.008, 0);
  parts.push(prepPart(disc, '#451a03'));

  // 16 radiating golden petals
  const petalCount = 16;
  for (let i = 0; i < petalCount; i++) {
    const angle = (i / petalCount) * Math.PI * 2;
    const petal = new THREE.ConeGeometry(0.012, 0.048, 4);
    petal.scale(1, 1, 0.3);
    petal.rotateX(Math.PI * 0.5);
    petal.translate(0, 0, 0.056);
    petal.rotateY(angle);
    petal.rotateX(0.35);
    petal.translate(0, h + 0.008, 0);
    parts.push(prepPart(petal, i % 2 === 0 ? '#facc15' : '#eab308'));
  }

  return mergeGeometries(parts, false);
}

function buildLotus() {
  const h = 0.11;
  const parts = createStemAndLeaves(h, 0.008);

  const center = new THREE.ConeGeometry(0.018, 0.02, 7);
  center.rotateX(Math.PI);
  center.translate(0, h + 0.014, 0);
  parts.push(prepPart(center, '#fde047'));

  const tiers = [
    { count: 6, tilt: 0.55, radius: 0.024, color: '#f472b6', y: h + 0.016 },
    { count: 8, tilt: 1.05, radius: 0.036, color: '#f9a8d4', y: h + 0.01 },
  ];

  tiers.forEach((tier, tIdx) => {
    for (let i = 0; i < tier.count; i++) {
      const angle = (i / tier.count) * Math.PI * 2 + tIdx * 0.35;
      const petal = new THREE.SphereGeometry(0.024, 5, 5);
      petal.scale(0.65, 1.45, 0.25);
      petal.rotateX(tier.tilt);
      petal.translate(0, tier.y, tier.radius);
      petal.rotateY(angle);
      parts.push(prepPart(petal, tier.color));
    }
  });

  return mergeGeometries(parts, false);
}

function buildLavender() {
  const h = 0.21;
  const parts = createStemAndLeaves(h, 0.006);

  // Stacked violet floret whorls along upper spike
  const shades = ['#7c3aed', '#8b5cf6', '#a78bfa'];
  for (let row = 0; row < 6; row++) {
    const y = h - 0.065 + row * 0.015;
    const florets = row === 5 ? 2 : 4;
    for (let i = 0; i < florets; i++) {
      const angle = (i / florets) * Math.PI * 2 + row * 0.6;
      const floret = new THREE.SphereGeometry(0.011, 5, 4);
      floret.scale(0.8, 1.25, 0.8);
      floret.translate(Math.cos(angle) * 0.011, y, Math.sin(angle) * 0.011);
      parts.push(prepPart(floret, shades[(row + i) % shades.length]));
    }
  }

  return mergeGeometries(parts, false);
}

function buildMarigold() {
  const h = 0.14;
  const parts = createStemAndLeaves(h, 0.008);

  // Dense pom-pom dome of ruffled orange/gold clusters
  const colors = ['#ea580c', '#f97316', '#fb923c'];
  const layers = [
    { count: 9, r: 0.028, y: h + 0.008, s: 0.018 },
    { count: 6, r: 0.018, y: h + 0.022, s: 0.016 },
    { count: 1, r: 0.0, y: h + 0.03, s: 0.018 },
  ];

  layers.forEach((layer, lIdx) => {
    for (let i = 0; i < layer.count; i++) {
      const angle = (i / layer.count) * Math.PI * 2 + lIdx * 0.5;
      const puff = new THREE.DodecahedronGeometry(layer.s, 0);
      puff.scale(1.1, 0.85, 1.1);
      puff.translate(
        Math.cos(angle) * layer.r,
        layer.y,
        Math.sin(angle) * layer.r
      );
      parts.push(prepPart(puff, colors[(i + lIdx) % colors.length]));
    }
  });

  return mergeGeometries(parts, false);
}

function buildDaisy() {
  const h = 0.14;
  const parts = createStemAndLeaves(h, 0.007);

  const center = new THREE.SphereGeometry(0.02, 7, 5);
  center.scale(1, 0.55, 1);
  center.translate(0, h + 0.006, 0);
  parts.push(prepPart(center, '#eab308'));

  const petalCount = 12;
  for (let i = 0; i < petalCount; i++) {
    const angle = (i / petalCount) * Math.PI * 2;
    const petal = new THREE.SphereGeometry(0.018, 5, 4);
    petal.scale(0.5, 0.2, 1.7);
    petal.translate(0, h + 0.004, 0.038);
    petal.rotateY(angle);
    parts.push(prepPart(petal, '#f8fafc'));
  }

  return mergeGeometries(parts, false);
}

function buildOrchid() {
  const h = 0.17;
  const parts = createStemAndLeaves(h, 0.007);

  // Exotic 5-petal symmetry + prominent lip
  const petalAngles = [0, 1.15, -1.15, 2.35, -2.35];
  petalAngles.forEach((a, idx) => {
    const petal = new THREE.SphereGeometry(0.024, 5, 5);
    petal.scale(idx === 0 ? 0.75 : 0.9, 1.35, 0.24);
    petal.rotateZ(a);
    petal.translate(0, h + 0.015, 0);
    parts.push(prepPart(petal, idx % 2 === 0 ? '#d946ef' : '#e879f9'));
  });

  const lip = new THREE.SphereGeometry(0.016, 6, 5);
  lip.scale(1.1, 0.85, 0.9);
  lip.translate(0, h + 0.006, 0.016);
  parts.push(prepPart(lip, '#facc15'));

  return mergeGeometries(parts, false);
}

function buildCherryBlossom() {
  const h = 0.13;
  const parts = createStemAndLeaves(h, 0.007);

  // Delicate center stamens
  const center = new THREE.SphereGeometry(0.012, 6, 4);
  center.scale(1, 0.6, 1);
  center.translate(0, h + 0.008, 0);
  parts.push(prepPart(center, '#f43f5e'));

  // 5 rounded sakura-pink petals
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const petal = new THREE.SphereGeometry(0.024, 6, 5);
    petal.scale(1.05, 0.22, 1.25);
    petal.rotateX(-0.25);
    petal.translate(0, h + 0.008, 0.028);
    petal.rotateY(angle);
    parts.push(prepPart(petal, '#fbcfe8'));
  }

  return mergeGeometries(parts, false);
}

function buildPoppy() {
  const h = 0.16;
  const parts = createStemAndLeaves(h, 0.007);

  // Dark charcoal-purple center boss
  const center = new THREE.SphereGeometry(0.017, 6, 5);
  center.translate(0, h + 0.012, 0);
  parts.push(prepPart(center, '#1e1b4b'));

  // 4 wide papery scarlet petals
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + 0.2;
    const petal = new THREE.SphereGeometry(0.032, 6, 5);
    petal.scale(1.25, 0.22, 1.15);
    petal.rotateX(-0.45);
    petal.translate(0, h + 0.014, 0.028);
    petal.rotateY(angle);
    parts.push(prepPart(petal, i % 2 === 0 ? '#ef4444' : '#dc2626'));
  }

  return mergeGeometries(parts, false);
}

function buildBluebell() {
  const h = 0.16;
  const parts = createStemAndLeaves(h, 0.006);

  // 3 nodding bell-shaped indigo blossoms
  const bells = [
    { y: h - 0.01, x: 0.022, rot: 0.5 },
    { y: h - 0.035, x: -0.02, rot: -0.45 },
    { y: h + 0.008, x: 0.008, rot: 0.25 },
  ];

  bells.forEach((b, idx) => {
    const bell = new THREE.ConeGeometry(0.018, 0.032, 6, 1, false);
    bell.rotateZ(b.rot);
    bell.translate(b.x, b.y, idx === 1 ? 0.01 : -0.006);
    parts.push(prepPart(bell, idx % 2 === 0 ? '#6366f1' : '#3b82f6'));
  });

  return mergeGeometries(parts, false);
}

function buildHibiscus() {
  const h = 0.15;
  const parts = createStemAndLeaves(h, 0.008);

  // 5 wide tropical funnel petals
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const petal = new THREE.SphereGeometry(0.03, 6, 5);
    petal.scale(1.15, 0.22, 1.35);
    petal.rotateX(-0.32);
    petal.translate(0, h + 0.01, 0.032);
    petal.rotateY(angle);
    parts.push(prepPart(petal, '#f43f5e'));
  }

  // Prominent stamen column + yellow pollen tip
  const stamen = new THREE.CylinderGeometry(0.003, 0.004, 0.048, 5);
  stamen.translate(0, h + 0.032, 0);
  parts.push(prepPart(stamen, '#fda4af'));

  const tip = new THREE.SphereGeometry(0.008, 5, 4);
  tip.translate(0, h + 0.056, 0);
  parts.push(prepPart(tip, '#facc15'));

  return mergeGeometries(parts, false);
}

const BUILDERS = {
  rose: buildRose,
  tulip: buildTulip,
  sunflower: buildSunflower,
  lotus: buildLotus,
  lavender: buildLavender,
  marigold: buildMarigold,
  daisy: buildDaisy,
  orchid: buildOrchid,
  cherry_blossom: buildCherryBlossom,
  poppy: buildPoppy,
  bluebell: buildBluebell,
  hibiscus: buildHibiscus,
};

/**
 * Generates and caches BufferGeometries for all 12 flower varieties.
 * @returns {Record<string, THREE.BufferGeometry>}
 */
export function generateAllFlowerGeometries() {
  const geometries = {};
  for (const [id, buildFn] of Object.entries(BUILDERS)) {
    geometries[id] = buildFn();
  }
  return geometries;
}
