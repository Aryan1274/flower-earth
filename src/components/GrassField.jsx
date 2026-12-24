import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { QUALITY } from '../utils/deviceTier';
import { getSurfaceRadius } from '../utils/earthTexture';

const TUFT_COUNT = QUALITY.globeGrassCount;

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
 * Builds a single curved, tapered multi-blade grass tuft BufferGeometry
 * with dark-root to bright-tip vertex colors (multiplied by per-instance tint).
 */
function createGrassTuftGeometry() {
  const blades = [];
  const allConfigs = [
    { angle: 0.0, lean: 0.055, height: 0.36, width: 0.024, offset: 0.0 },
    { angle: 0.85, lean: 0.075, height: 0.31, width: 0.021, offset: 0.018 },
    { angle: 1.75, lean: 0.065, height: 0.39, width: 0.023, offset: 0.015 },
    { angle: 2.6, lean: 0.08, height: 0.28, width: 0.02, offset: 0.02 },
    { angle: 3.45, lean: 0.06, height: 0.34, width: 0.021, offset: 0.014 },
    { angle: 4.3, lean: 0.075, height: 0.3, width: 0.02, offset: 0.017 },
  ];
  const bladeConfigs = allConfigs.slice(0, QUALITY.globeGrassBlades);

  const rootColor = new THREE.Color('#3b5f2a');
  const midColor = new THREE.Color('#97c95c');
  const tipColor = new THREE.Color('#eef7b2');

  for (const cfg of bladeConfigs) {
    // 2-segment tapered curved blade (saves 33% triangles with identical silhouette)
    const segs = 2;
    const positions = [];
    const colors = [];

    const cosA = Math.cos(cfg.angle);
    const sinA = Math.sin(cfg.angle);

    for (let s = 0; s < segs; s++) {
      const t0 = s / segs;
      const t1 = (s + 1) / segs;

      const y0 = t0 * cfg.height;
      const y1 = t1 * cfg.height;

      const w0 = cfg.width * (1 - t0 * 0.88);
      const w1 = cfg.width * (1 - t1 * 0.96);

      // Quadratic outward curl
      const r0 = cfg.offset + t0 * t0 * cfg.lean;
      const r1 = cfg.offset + t1 * t1 * cfg.lean;

      const cx0 = cosA * r0;
      const cz0 = sinA * r0;
      const cx1 = cosA * r1;
      const cz1 = sinA * r1;

      // Perpendicular width vector
      const px = -sinA;
      const pz = cosA;

      const v0L = [cx0 - px * w0, y0, cz0 - pz * w0];
      const v0R = [cx0 + px * w0, y0, cz0 + pz * w0];
      const v1L = [cx1 - px * w1, y1, cz1 - pz * w1];
      const v1R = [cx1 + px * w1, y1, cz1 + pz * w1];

      const c0 = new THREE.Color().lerpColors(
        t0 < 0.5 ? rootColor : midColor,
        t0 < 0.5 ? midColor : tipColor,
        t0 < 0.5 ? t0 * 2 : (t0 - 0.5) * 2
      );
      const c1 = new THREE.Color().lerpColors(
        t1 < 0.5 ? rootColor : midColor,
        t1 < 0.5 ? midColor : tipColor,
        t1 < 0.5 ? t1 * 2 : (t1 - 0.5) * 2
      );

      // Triangle 1
      positions.push(...v0L, ...v0R, ...v1R);
      colors.push(c0.r, c0.g, c0.b, c0.r, c0.g, c0.b, c1.r, c1.g, c1.b);

      // Triangle 2
      positions.push(...v0L, ...v1R, ...v1L);
      colors.push(c0.r, c0.g, c0.b, c1.r, c1.g, c1.b, c1.r, c1.g, c1.b);
    }

    const bladeGeo = new THREE.BufferGeometry();
    bladeGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(positions, 3)
    );
    bladeGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    bladeGeo.computeVertexNormals();
    blades.push(bladeGeo);
  }

  return mergeGeometries(blades, false);
}

export default function GrassField() {
  const meshRef = useRef(null);
  const timeUniform = useMemo(() => ({ value: 0 }), []);
  const geometry = useMemo(() => createGrassTuftGeometry(), []);

  const { matrices, colors } = useMemo(() => {
    const rand = mulberry32(99107);
    const mats = [];
    const cols = [];

    const palette = [
      new THREE.Color('#4ade80'), // fresh meadow green
      new THREE.Color('#65a30d'), // yellow-green
      new THREE.Color('#22c55e'), // vibrant emerald
      new THREE.Color('#84cc16'), // sunlit lime
      new THREE.Color('#a3b85b'), // warm meadow straw-green
    ];

    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const up = new THREE.Vector3(0, 1, 0);
    const normal = new THREE.Vector3();
    const pos = new THREE.Vector3();
    const alignQuat = new THREE.Quaternion();
    const spinQuat = new THREE.Quaternion();
    const scaleVec = new THREE.Vector3();

    for (let i = 0; i < TUFT_COUNT; i++) {
      const y = 1 - ((i + rand() * 0.9) / TUFT_COUNT) * 2;
      const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i + (rand() - 0.5) * 0.25;

      const nx = Math.cos(theta) * radiusAtY;
      const ny = y;
      const nz = Math.sin(theta) * radiusAtY;

      normal.set(nx, ny, nz).normalize();
      const surfaceR = getSurfaceRadius(nx, ny, nz);
      pos.copy(normal).multiplyScalar(surfaceR - 0.02);

      alignQuat.setFromUnitVectors(up, normal);
      spinQuat.setFromAxisAngle(up, rand() * Math.PI * 2);
      alignQuat.multiply(spinQuat);

      const widthBoost = QUALITY.isMobile ? 1.38 : 1.0;
      const widthScale = (1.15 + rand() * 0.85) * widthBoost;
      const heightScale = 0.85 + rand() * 0.8;
      scaleVec.set(widthScale, heightScale, widthScale);

      mats.push(new THREE.Matrix4().compose(pos, alignQuat, scaleVec));
      cols.push(palette[Math.floor(rand() * palette.length)]);
    }

    return { matrices: mats, colors: cols };
  }, []);

  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = timeUniform;
      shader.vertexShader =
        `uniform float uTime;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          float grassMask = pow(max(0.0, position.y) * 7.5, 1.35);
          #ifdef USE_INSTANCING
            vec3 gOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          #else
            vec3 gOrigin = vec3(0.0);
          #endif
          float gPhase = gOrigin.x * 2.1 + gOrigin.y * 1.7 + gOrigin.z * 2.4;
          float gust = sin(uTime * 1.9 + gPhase) * 0.011 + sin(uTime * 3.4 + gPhase * 1.7) * 0.004;
          transformed.x += gust * grassMask;
          transformed.z += cos(uTime * 1.65 + gPhase * 1.15) * 0.01 * grassMask;
          `
        );
    };
    mat.customProgramCacheKey = () => 'live-grass-wind-v1';
    return mat;
  }, [timeUniform]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    for (let i = 0; i < matrices.length; i++) {
      mesh.setMatrixAt(i, matrices[i]);
      mesh.setColorAt(i, colors[i]);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [matrices, colors]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame(({ clock }) => {
    timeUniform.value = clock.getElapsedTime();
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, TUFT_COUNT]}
      frustumCulled={false}
      raycast={() => null}
    />
  );
}
