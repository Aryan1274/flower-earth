import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FLOWERS_DATA, FLOWERS_BY_ID } from '../data/flowersData';
import atlasMeta from '../data/gardenAtlas.json';
import { CAMERA_STATES } from '../utils/constants';
import { QUALITY } from '../utils/deviceTier';
import { computeDayNightState, getHourFromElapsed } from '../utils/dayNight';
import { getArchetypeTileUV, getFlowerAtlasTexture } from '../utils/flowerAtlas';
import { createBotanicalCrossGeometry } from '../utils/flowerGenerator';

const PATCH_SIZE = 54;
const HALF_PATCH = PATCH_SIZE * 0.5;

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

function createFlatGrassGeometry() {
  const blades = [];
  const configs = [
    { angle: 0.0, lean: 0.06, height: 0.36, width: 0.025, offset: 0.0 },
    { angle: 1.25, lean: 0.075, height: 0.32, width: 0.022, offset: 0.016 },
    { angle: 2.5, lean: 0.065, height: 0.39, width: 0.024, offset: 0.015 },
    { angle: 3.8, lean: 0.08, height: 0.29, width: 0.021, offset: 0.018 },
    { angle: 5.05, lean: 0.06, height: 0.35, width: 0.022, offset: 0.014 },
  ].slice(0, QUALITY.isMobile ? 4 : 5);

  const rootColor = new THREE.Color('#3b5f2a');
  const midColor = new THREE.Color('#97c95c');
  const tipColor = new THREE.Color('#eef7b2');

  for (const cfg of configs) {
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
      const w0 = cfg.width * (1 - t0 * 0.85);
      const w1 = cfg.width * (1 - t1 * 0.96);
      const r0 = cfg.offset + t0 * t0 * cfg.lean;
      const r1 = cfg.offset + t1 * t1 * cfg.lean;

      const cx0 = cosA * r0;
      const cz0 = sinA * r0;
      const cx1 = cosA * r1;
      const cz1 = sinA * r1;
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

      positions.push(...v0L, ...v0R, ...v1R, ...v0L, ...v1R, ...v1L);
      colors.push(
        c0.r, c0.g, c0.b, c0.r, c0.g, c0.b, c1.r, c1.g, c1.b,
        c0.r, c0.g, c0.b, c1.r, c1.g, c1.b, c1.r, c1.g, c1.b
      );
    }

    const bladeGeo = new THREE.BufferGeometry();
    bladeGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    bladeGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    bladeGeo.computeVertexNormals();
    blades.push(bladeGeo);
  }

  return mergeGeometries(blades, false);
}

function createCrossCardGeo() {
  const p1 = new THREE.PlaneGeometry(1, 1, 1, 1);
  p1.translate(0, 0.5, 0);
  const p2 = new THREE.PlaneGeometry(1, 1, 1, 1);
  p2.translate(0, 0.5, 0);
  p2.rotateY(Math.PI * 0.5);
  const merged = mergeGeometries([p1.toNonIndexed(), p2.toNonIndexed()], false);
  merged.computeVertexNormals();
  return merged;
}

function createMountainRingGeometry(radius, radialSegs, minH, maxH, seed) {
  const positions = [];
  const colors = [];
  const baseCol = new THREE.Color('#2d4a3e');
  const peakCol = new THREE.Color('#5a7a78');

  const heights = [];
  for (let i = 0; i <= radialSegs; i++) {
    const a = (i / radialSegs) * Math.PI * 2;
    const n1 = Math.sin(a * 5 + seed) * 0.5 + 0.5;
    const n2 = Math.sin(a * 13 + seed * 2.1) * 0.5 + 0.5;
    const n3 = Math.cos(a * 23 - seed * 1.4) * 0.5 + 0.5;
    const h = minH + (maxH - minH) * (n1 * 0.5 + n2 * 0.32 + n3 * 0.18);
    heights.push(h);
  }

  for (let i = 0; i < radialSegs; i++) {
    const a0 = (i / radialSegs) * Math.PI * 2;
    const a1 = ((i + 1) / radialSegs) * Math.PI * 2;
    const x0 = Math.cos(a0) * radius;
    const z0 = Math.sin(a0) * radius;
    const x1 = Math.cos(a1) * radius;
    const z1 = Math.sin(a1) * radius;
    const h0 = heights[i];
    const h1 = heights[i + 1];

    // Quad (2 triangles) from y=-1 to peak height
    positions.push(
      x0, -1, z0, x1, -1, z1, x1, h1, z1,
      x0, -1, z0, x1, h1, z1, x0, h0, z0
    );
    colors.push(
      baseCol.r, baseCol.g, baseCol.b,
      baseCol.r, baseCol.g, baseCol.b,
      peakCol.r, peakCol.g, peakCol.b,
      baseCol.r, baseCol.g, baseCol.b,
      peakCol.r, peakCol.g, peakCol.b,
      peakCol.r, peakCol.g, peakCol.b
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function createButterflyWingGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.008);
  shape.bezierCurveTo(0.025, 0.035, 0.06, 0.032, 0.055, 0.006);
  shape.bezierCurveTo(0.05, -0.005, 0.025, -0.004, 0.015, -0.006);
  shape.bezierCurveTo(0.042, -0.012, 0.038, -0.034, 0.012, -0.032);
  shape.bezierCurveTo(0.004, -0.03, 0, -0.014, 0, -0.008);

  const rightWing = new THREE.ShapeGeometry(shape, 5);
  rightWing.rotateX(-Math.PI / 2);
  const leftWing = rightWing.clone();
  leftWing.scale(-1, 1, 1);

  const r = rightWing.toNonIndexed();
  const l = leftWing.toNonIndexed();
  const rPos = r.getAttribute('position').array;
  const lPos = l.getAttribute('position').array;
  const combined = new Float32Array(rPos.length + lPos.length);
  combined.set(rPos, 0);
  combined.set(lPos, rPos.length);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(combined, 3));
  geo.computeVertexNormals();
  return geo;
}

export default function FlatGardenWorld({
  cameraState,
  isTransitioning,
  povStateRef,
  selectedFlower,
  onSelectFlower,
  onTimeUpdate,
}) {
  const { camera, scene } = useThree();

  // Refs for dynamic day/night & camera-centered objects
  const skyGroupRef = useRef(null);
  const groundRef = useRef(null);
  const mountainGroupRef = useRef(null);
  const sunGroupRef = useRef(null);
  const moonGroupRef = useRef(null);
  const sunMatRef = useRef(null);
  const sunHaloMatRef = useRef(null);
  const moonMatRef = useRef(null);
  const moonHaloMatRef = useRef(null);
  const sunLightRef = useRef(null);
  const moonLightRef = useRef(null);
  const ambientLightRef = useRef(null);
  const hemiLightRef = useRef(null);
  const skyMatRef = useRef(null);
  const starMatRef = useRef(null);
  const fireflyMatRef = useRef(null);

  const grassRef = useRef(null);
  const spriteRef = useRef(null);
  const flowerRef = useRef(null);
  const butterflyRef = useRef(null);
  const auraRef = useRef(null);
  const sparklesRef = useRef(null);
  const clickedFlowerPosRef = useRef(null);

  const timeUniform = useMemo(() => ({ value: 0 }), []);
  const camXZUniform = useMemo(() => ({ value: new THREE.Vector2(0, 0) }), []);
  const clearingActiveUniform = useMemo(() => ({ value: 0 }), []);
  const lastFlowerWrapRef = useRef({ x: 9999, z: 9999, friend: false });
  const lastDisplayedMinuteRef = useRef(-1);

  const dayStateRef = useRef({
    skyZenith: new THREE.Color('#4ea2e8'),
    skyHorizon: new THREE.Color('#d4efff'),
    fogColor: new THREE.Color('#c5e6fc'),
    sunDir: new THREE.Vector3(0.5, 0.7, -0.3),
    moonDir: new THREE.Vector3(-0.5, -0.7, 0.3),
    sunLightColor: new THREE.Color('#fff6e0'),
    sunLightIntensity: 0.85,
    moonLightIntensity: 0,
    ambientIntensity: 0.45,
    ambientColor: new THREE.Color('#d8ecff'),
    hemiIntensity: 0.5,
    hemiSkyColor: new THREE.Color('#b8e2ff'),
    hemiGroundColor: new THREE.Color('#355c2e'),
    dayFactor: 1,
    nightFactor: 0,
    sunOpacity: 1,
    moonOpacity: 0,
    starOpacity: 0,
    fireflyOpacity: 0,
  });

  // Set up scene Fog for infinite horizon blending
  useEffect(() => {
    const prevFog = scene.fog;
    scene.fog = new THREE.Fog('#c5e6fc', 26, 215);
    return () => {
      scene.fog = prevFog || null;
    };
  }, [scene]);

  // 1. Infinite Ground Plane Material (world-space procedural meadow shader)
  const groundMaterial = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      roughness: 0.86,
      metalness: 0.02,
    });
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader =
        `varying vec3 vMeadowWorldPos;\n` +
        shader.vertexShader.replace(
          '#include <worldpos_vertex>',
          `
          #include <worldpos_vertex>
          vMeadowWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          `
        );
      shader.fragmentShader =
        `varying vec3 vMeadowWorldPos;\n` +
        `float mHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n` +
        `float mNoise(vec2 p){
          vec2 i = floor(p); vec2 f = fract(p);
          f = f*f*(3.0-2.0*f);
          return mix(mix(mHash(i), mHash(i+vec2(1,0)), f.x),
                     mix(mHash(i+vec2(0,1)), mHash(i+vec2(1,1)), f.x), f.y);
        }\n` +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
          #include <color_fragment>
          vec2 wp = vMeadowWorldPos.xz;
          float macro = mNoise(wp * 0.08);
          float micro = mNoise(wp * 0.55);
          vec3 soil = vec3(0.16, 0.24, 0.12);
          vec3 lush = vec3(0.18, 0.44, 0.17);
          vec3 sunlit = vec3(0.34, 0.58, 0.21);
          vec3 col = mix(soil, lush, smoothstep(0.22, 0.65, macro));
          col = mix(col, sunlit, micro * 0.42);
          diffuseColor.rgb *= col * 2.1;
          `
        );
    };
    mat.customProgramCacheKey = () => 'infinite-flat-meadow-v1';
    return mat;
  }, []);

  // 2. Distant 360° Mountain Rings
  const innerMountainGeo = useMemo(
    () => createMountainRingGeometry(152, 96, 6, 20, 1.7),
    []
  );
  const outerMountainGeo = useMemo(
    () => createMountainRingGeometry(192, 112, 14, 34, 5.3),
    []
  );

  // 3. Sky Dome Shader
  const skyUniforms = useMemo(
    () => ({
      uZenith: { value: new THREE.Color('#4ea2e8') },
      uHorizon: { value: new THREE.Color('#d4efff') },
    }),
    []
  );

  // 4. Night Stars
  const { starGeo, starUniforms } = useMemo(() => {
    const count = QUALITY.isMobile ? 550 : 1100;
    const pos = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.46; // Upper hemisphere
      const r = 240;
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      phase[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    return {
      starGeo: geo,
      starUniforms: {
        uTime: timeUniform,
        uOpacity: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
      },
    };
  }, [timeUniform]);

  // 5. Night Fireflies (Jugnu) - GPU wrapped around camera
  const { fireflyGeo, fireflyUniforms } = useMemo(() => {
    const count = QUALITY.fireflyCount;
    const rand = mulberry32(88421);
    const pos = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    const scale = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rand() - 0.5) * 44;
      pos[i * 3 + 1] = 0.25 + rand() * 1.65;
      pos[i * 3 + 2] = (rand() - 0.5) * 44;
      phase[i] = rand() * Math.PI * 2;
      scale[i] = 0.8 + rand() * 1.1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scale, 1));
    return {
      fireflyGeo: geo,
      fireflyUniforms: {
        uTime: timeUniform,
        uCamXZ: camXZUniform,
        uOpacity: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
      },
    };
  }, [timeUniform, camXZUniform]);

  // 6. Wrapping Grass Field
  const grassGeo = useMemo(() => createFlatGrassGeometry(), []);
  const grassMat = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.8,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = timeUniform;
      shader.uniforms.uCamXZ = camXZUniform;
      shader.vertexShader =
        `uniform float uTime;\nuniform vec2 uCamXZ;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          #ifdef USE_INSTANCING
            vec2 baseXZ = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
            vec2 relXZ = mod(baseXZ - uCamXZ + ${HALF_PATCH.toFixed(1)}, ${PATCH_SIZE.toFixed(1)}) - ${HALF_PATCH.toFixed(1)};
            vec2 worldXZ = uCamXZ + relXZ;
            vec2 deltaXZ = worldXZ - baseXZ;
          #else
            vec2 worldXZ = vec2(0.0);
            vec2 deltaXZ = vec2(0.0);
          #endif
          float grassMask = pow(max(0.0, position.y) * 5.0, 1.3);
          float gPhase = worldXZ.x * 0.9 + worldXZ.y * 1.1;
          transformed.x += sin(uTime * 1.9 + gPhase) * 0.018 * grassMask;
          transformed.z += cos(uTime * 1.6 + gPhase * 1.2) * 0.016 * grassMask;
          `
        ).replace(
          '#include <project_vertex>',
          `
          vec4 mvPosition = vec4( transformed, 1.0 );
          #ifdef USE_INSTANCING
            mat4 wrappedMat = instanceMatrix;
            wrappedMat[3][0] += deltaXZ.x;
            wrappedMat[3][2] += deltaXZ.y;
            mvPosition = wrappedMat * mvPosition;
          #endif
          mvPosition = modelViewMatrix * mvPosition;
          gl_Position = projectionMatrix * mvPosition;
          `
        );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
        #include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * 0.14;
        `
      );
    };
    mat.customProgramCacheKey = () => 'flat-wrapping-grass-v2';
    return mat;
  }, [timeUniform, camXZUniform]);

  useEffect(() => {
    const mesh = grassRef.current;
    if (!mesh) return;
    const rand = mulberry32(19283);
    const palette = [
      new THREE.Color('#4ade80'),
      new THREE.Color('#65a30d'),
      new THREE.Color('#22c55e'),
      new THREE.Color('#84cc16'),
      new THREE.Color('#9ab856'),
    ];
    const mat4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i < QUALITY.flatGrassCount; i++) {
      pos.set((rand() - 0.5) * PATCH_SIZE, -0.02, (rand() - 0.5) * PATCH_SIZE);
      quat.setFromAxisAngle(up, rand() * Math.PI * 2);
      const w = (1.1 + rand() * 0.85) * (QUALITY.isMobile ? 1.3 : 1.0);
      const h = 0.85 + rand() * 0.85;
      scale.set(w, h, w);
      mat4.compose(pos, quat, scale);
      mesh.setMatrixAt(i, mat4);
      mesh.setColorAt(i, palette[Math.floor(rand() * palette.length)]);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, []);

  // 7. Wrapping GardenSprites (photographic botanical foliage)
  const spriteTex = useLoader(THREE.TextureLoader, '/garden/atlas.webp');
  const spriteGeo = useMemo(() => createCrossCardGeo(), []);
  useEffect(() => {
    spriteTex.colorSpace = THREE.SRGBColorSpace;
    spriteTex.anisotropy = QUALITY.anisotropy;
    spriteTex.needsUpdate = true;
  }, [spriteTex]);

  const spriteMat = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      map: spriteTex,
      alphaTest: 0.38,
      roughness: 0.6,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = timeUniform;
      shader.uniforms.uCamXZ = camXZUniform;
      shader.uniforms.uClearingActive = clearingActiveUniform;
      shader.vertexShader =
        `uniform float uTime;\nuniform vec2 uCamXZ;\nuniform float uClearingActive;\nattribute vec4 aUvRect;\n` +
        shader.vertexShader
          .replace(
            '#include <uv_vertex>',
            `
            #include <uv_vertex>
            #ifdef USE_MAP
              vMapUv = aUvRect.xy + vMapUv * aUvRect.zw;
            #endif
            `
          )
          .replace(
            '#include <begin_vertex>',
            `
            #include <begin_vertex>
            #ifdef USE_INSTANCING
              vec2 sBaseXZ = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
              vec2 sRelXZ = mod(sBaseXZ - uCamXZ + ${HALF_PATCH.toFixed(1)}, ${PATCH_SIZE.toFixed(1)}) - ${HALF_PATCH.toFixed(1)};
              vec2 sWorldXZ = uCamXZ + sRelXZ;
              vec2 sDeltaXZ = sWorldXZ - sBaseXZ;
            #else
              vec2 sWorldXZ = vec2(0.0);
              vec2 sDeltaXZ = vec2(0.0);
            #endif
            float swayMask = max(0.0, position.y) * 1.4;
            float ph = sWorldXZ.x * 1.4 + sWorldXZ.y * 1.7;
            transformed.x += sin(uTime * 1.7 + ph) * 0.04 * swayMask;
            transformed.z += cos(uTime * 1.45 + ph * 1.1) * 0.035 * swayMask;
            `
          )
          .replace(
            '#include <project_vertex>',
            `
            vec4 mvPosition = vec4( transformed, 1.0 );
            #ifdef USE_INSTANCING
              mat4 wrappedMat = instanceMatrix;
              wrappedMat[3][0] += sDeltaXZ.x;
              wrappedMat[3][2] += sDeltaXZ.y;
              if (uClearingActive > 0.5 && length(sWorldXZ - vec2(0.0, -2.1)) < 1.15) {
                mvPosition = vec4(0.0, -100.0, 0.0, 1.0);
              } else {
                mvPosition = wrappedMat * mvPosition;
              }
            #endif
            mvPosition = modelViewMatrix * mvPosition;
            gl_Position = projectionMatrix * mvPosition;
            `
          );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
        #include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * 0.34;
        `
      );
    };
    mat.customProgramCacheKey = () => 'flat-wrapping-sprites-v3';
    return mat;
  }, [spriteTex, timeUniform, camXZUniform, clearingActiveUniform]);

  useEffect(() => {
    const mesh = spriteRef.current;
    if (!mesh) return;
    const rand = mulberry32(44119);
    const sprites = atlasMeta.sprites.filter(
      (s) => s.kind === 'plant' || s.kind === 'leaf' || s.kind === 'head'
    );
    const W = atlasMeta.width;
    const H = atlasMeta.height;
    const uvRects = new Float32Array(QUALITY.flatSpriteCount * 4);
    const mat4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i < QUALITY.flatSpriteCount; i++) {
      pos.set((rand() - 0.5) * PATCH_SIZE, -0.02, (rand() - 0.5) * PATCH_SIZE);
      quat.setFromAxisAngle(up, rand() * Math.PI * 2);
      const sp = sprites[Math.floor(rand() * sprites.length)];
      const aspect = sp.w / sp.h;
      const baseH =
        (sp.kind === 'head' ? 0.42 + rand() * 0.22 : 0.68 + rand() * 0.42) *
        (QUALITY.isMobile ? 1.15 : 1.0);
      scale.set(baseH * aspect, baseH, baseH * aspect);
      mat4.compose(pos, quat, scale);
      mesh.setMatrixAt(i, mat4);

      uvRects[i * 4] = sp.x / W;
      uvRects[i * 4 + 1] = 1 - (sp.y + sp.h) / H;
      uvRects[i * 4 + 2] = sp.w / W;
      uvRects[i * 4 + 3] = sp.h / H;
    }

    spriteGeo.setAttribute('aUvRect', new THREE.InstancedBufferAttribute(uvRects, 4));
    mesh.instanceMatrix.needsUpdate = true;
  }, [spriteGeo]);

  // 8. Wrapping 3D Flowers (clickable!)
  const flowerAtlas = useMemo(() => getFlowerAtlasTexture(), []);
  const flowerGeo = useMemo(() => createBotanicalCrossGeometry(), []);
  const flowerInstances = useMemo(() => {
    const rand = mulberry32(55201);
    const list = [];
    for (let i = 0; i < QUALITY.flatFlowerCount; i++) {
      const variety = FLOWERS_DATA[Math.floor(rand() * FLOWERS_DATA.length)];
      const s =
        (1.05 + rand() * 0.65) *
        (variety.scale || 1.0) *
        (QUALITY.isMobile ? 1.15 : 1.0);
      list.push({
        baseX: (rand() - 0.5) * PATCH_SIZE,
        baseZ: (rand() - 0.5) * PATCH_SIZE,
        rotY: rand() * Math.PI * 2,
        sx: s,
        sy: s * (0.9 + rand() * 0.25),
        flowerId: variety.id,
        color: new THREE.Color(variety.color),
        tileUV: getArchetypeTileUV(variety.archetype),
      });
    }
    return list;
  }, []);

  const flowerMat = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      map: flowerAtlas,
      alphaTest: 0.32,
      roughness: 0.56,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = timeUniform;
      shader.vertexShader =
        `uniform float uTime;\nattribute vec2 aTileOffset;\nattribute vec3 aPetalColor;\nvarying vec2 vTileOffset;\nvarying vec3 vPetalColor;\n` +
        shader.vertexShader
          .replace(
            '#include <uv_vertex>',
            `
            #include <uv_vertex>
            vTileOffset = aTileOffset;
            vPetalColor = aPetalColor;
            #ifdef USE_MAP
              vMapUv = vMapUv + aTileOffset;
            #endif
            `
          )
          .replace(
            '#include <begin_vertex>',
            `
            #include <begin_vertex>
            float swayMask = max(0.0, position.y) * 3.8;
            #ifdef USE_INSTANCING
              vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
            #else
              vec3 instOrigin = vec3(0.0);
            #endif
            float phase = instOrigin.x * 1.4 + instOrigin.z * 1.7;
            transformed.x += sin(uTime * 1.85 + phase) * 0.011 * swayMask;
            transformed.z += cos(uTime * 1.55 + phase * 1.2) * 0.01 * swayMask;
            `
          );
      shader.fragmentShader =
        `varying vec2 vTileOffset;\nvarying vec3 vPetalColor;\n` +
        shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
            #include <map_fragment>
            float maxC = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
            float minC = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
            float isPetal = 1.0 - smoothstep(0.06, 0.2, maxC - minC);
            diffuseColor.rgb *= mix(vec3(1.0), vPetalColor, isPetal);
            `
          )
          .replace(
            '#include <emissivemap_fragment>',
            `
            #include <emissivemap_fragment>
            float eMax = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
            float eMin = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
            float ePetal = 1.0 - smoothstep(0.06, 0.22, eMax - eMin);
            totalEmissiveRadiance += diffuseColor.rgb * 0.24 + vPetalColor * ePetal * 0.14;
            `
          );
    };
    mat.customProgramCacheKey = () => 'flat-flower-carpet-v2';
    return mat;
  }, [flowerAtlas, timeUniform]);

  useEffect(() => {
    const mesh = flowerRef.current;
    if (!mesh) return;
    const tileOffsets = new Float32Array(flowerInstances.length * 2);
    const petalColors = new Float32Array(flowerInstances.length * 3);
    for (let i = 0; i < flowerInstances.length; i++) {
      const it = flowerInstances[i];
      tileOffsets[i * 2] = it.tileUV[0];
      tileOffsets[i * 2 + 1] = it.tileUV[1];
      petalColors[i * 3] = it.color.r;
      petalColors[i * 3 + 1] = it.color.g;
      petalColors[i * 3 + 2] = it.color.b;
    }
    flowerGeo.setAttribute('aTileOffset', new THREE.InstancedBufferAttribute(tileOffsets, 2));
    flowerGeo.setAttribute('aPetalColor', new THREE.InstancedBufferAttribute(petalColors, 3));
  }, [flowerInstances, flowerGeo]);

  // 9. Flat-world Butterflies
  const butterflyGeo = useMemo(() => createButterflyWingGeometry(), []);
  const butterflyMat = useMemo(() => {
    const mat = new THREE.MeshBasicMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = timeUniform;
      shader.vertexShader =
        `uniform float uTime;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          #ifdef USE_INSTANCING
            float bPhase = instanceMatrix[3][0] * 1.7 + instanceMatrix[3][2] * 2.1;
          #else
            float bPhase = 0.0;
          #endif
          float flap = sin(uTime * 11.5 + bPhase) * 0.85;
          float wingDist = abs(position.x);
          transformed.y += sin(flap) * wingDist * 0.95;
          transformed.x *= (1.0 - (1.0 - cos(flap)) * 0.25);
          `
        );
    };
    mat.customProgramCacheKey = () => 'flat-butterfly-wing-v1';
    return mat;
  }, [timeUniform]);

  const butterflyStates = useMemo(() => {
    const colors = ['#67e8f9', '#f472b6', '#c084fc', '#fde047', '#7dd3fc'];
    const list = [];
    const rand = mulberry32(31415);
    for (let i = 0; i < QUALITY.flatButterflyCount; i++) {
      const angle = rand() * Math.PI * 2;
      list.push({
        x: (rand() - 0.5) * 32,
        y: 0.95 + rand() * 1.1,
        z: (rand() - 0.5) * 32,
        dirX: Math.cos(angle),
        dirZ: Math.sin(angle),
        speed: 1.0 + rand() * 0.7,
        phase: rand() * Math.PI * 2,
        scale: 1.2 + rand() * 0.35,
        color: new THREE.Color(colors[i % colors.length]),
      });
    }
    return list;
  }, []);

  useEffect(() => {
    const mesh = butterflyRef.current;
    if (!mesh) return;
    for (let i = 0; i < butterflyStates.length; i++) {
      mesh.setColorAt(i, butterflyStates[i].color);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [butterflyStates]);

  // Dispose geometries & materials on unmount
  useEffect(() => {
    return () => {
      groundMaterial.dispose();
      innerMountainGeo.dispose();
      outerMountainGeo.dispose();
      starGeo.dispose();
      fireflyGeo.dispose();
      grassGeo.dispose();
      grassMat.dispose();
      spriteGeo.dispose();
      spriteMat.dispose();
      flowerGeo.dispose();
      flowerMat.dispose();
      butterflyGeo.dispose();
      butterflyMat.dispose();
    };
  }, [
    groundMaterial,
    innerMountainGeo,
    outerMountainGeo,
    starGeo,
    fireflyGeo,
    grassGeo,
    grassMat,
    spriteGeo,
    spriteMat,
    flowerGeo,
    flowerMat,
    butterflyGeo,
    butterflyMat,
  ]);

  const scratch = useMemo(
    () => ({
      mat4: new THREE.Matrix4(),
      pos: new THREE.Vector3(),
      quat: new THREE.Quaternion(),
      scale: new THREE.Vector3(),
      up: new THREE.Vector3(0, 1, 0),
      basis: new THREE.Matrix4(),
      right: new THREE.Vector3(),
      fwd: new THREE.Vector3(),
    }),
    []
  );

  const isButterflyPOV = cameraState === CAMERA_STATES.BUTTERFLY_FLY;
  const isFriendSpecial = Boolean(selectedFlower?.isFriendSpecial);

  useEffect(() => {
    clearingActiveUniform.value = isFriendSpecial ? 1.0 : 0.0;
    // Force flower re-wrap when friend clearing state toggles
    lastFlowerWrapRef.current.x = 9999;
  }, [isFriendSpecial, clearingActiveUniform]);

  // Dedicated Friend Flower material (standalone mesh with custom tile UV & petal color)
  const friendFlowerMat = useMemo(() => {
    if (!selectedFlower?.isFriendSpecial) return null;
    const tileUV = getArchetypeTileUV(selectedFlower.archetype || 'daisy');
    const petalCol = new THREE.Color(selectedFlower.color || '#ffffff');
    const mat = new THREE.MeshStandardMaterial({
      map: flowerAtlas,
      alphaTest: 0.32,
      roughness: 0.45,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTileOffset = { value: new THREE.Vector2(tileUV[0], tileUV[1]) };
      shader.uniforms.uPetalColor = { value: petalCol };
      shader.uniforms.uTime = timeUniform;
      shader.vertexShader =
        `uniform vec2 uTileOffset;\nuniform float uTime;\n` +
        shader.vertexShader
          .replace(
            '#include <uv_vertex>',
            `
            #include <uv_vertex>
            #ifdef USE_MAP
              vMapUv = vMapUv + uTileOffset;
            #endif
            `
          )
          .replace(
            '#include <begin_vertex>',
            `
            #include <begin_vertex>
            float swayMask = max(0.0, position.y) * 3.5;
            transformed.x += sin(uTime * 1.8) * 0.012 * swayMask;
            `
          );
      shader.fragmentShader =
        `uniform vec3 uPetalColor;\n` +
        shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
            #include <map_fragment>
            float maxC = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
            float minC = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
            float isPetal = 1.0 - smoothstep(0.06, 0.2, maxC - minC);
            diffuseColor.rgb *= mix(vec3(1.0), uPetalColor, isPetal);
            `
          )
          .replace(
            '#include <emissivemap_fragment>',
            `
            #include <emissivemap_fragment>
            float eMax = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
            float eMin = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
            float ePetal = 1.0 - smoothstep(0.06, 0.22, eMax - eMin);
            totalEmissiveRadiance += diffuseColor.rgb * 0.35 + uPetalColor * ePetal * 0.38;
            `
          );
    };
    mat.customProgramCacheKey = () =>
      `friend-flower-${selectedFlower.id}-${selectedFlower.color}`;
    return mat;
  }, [selectedFlower, flowerAtlas, timeUniform]);

  useEffect(() => {
    return () => {
      if (friendFlowerMat) friendFlowerMat.dispose();
    };
  }, [friendFlowerMat]);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    const dt = Math.min(delta, 0.05);
    timeUniform.value = t;

    const camX = camera.position.x;
    const camZ = camera.position.z;
    camXZUniform.value.set(camX, camZ);

    // 1. Update 24-hour Day/Night Cycle
    const hour = getHourFromElapsed(t);
    const ds = computeDayNightState(hour, dayStateRef.current);

    const displayMin = Math.floor(hour * 60);
    if (displayMin !== lastDisplayedMinuteRef.current) {
      lastDisplayedMinuteRef.current = displayMin;
      onTimeUpdate?.(hour);
    }

    if (scene.fog) {
      scene.fog.color.copy(ds.fogColor);
    }
    if (skyMatRef.current) {
      skyMatRef.current.uniforms.uZenith.value.copy(ds.skyZenith);
      skyMatRef.current.uniforms.uHorizon.value.copy(ds.skyHorizon);
    }
    if (starMatRef.current) {
      starMatRef.current.uniforms.uOpacity.value = ds.starOpacity;
    }
    if (fireflyMatRef.current) {
      fireflyMatRef.current.uniforms.uOpacity.value = ds.fireflyOpacity;
    }

    // Lighting updates
    if (sunLightRef.current) {
      sunLightRef.current.position
        .copy(camera.position)
        .addScaledVector(ds.sunDir, 60);
      sunLightRef.current.color.copy(ds.sunLightColor);
      sunLightRef.current.intensity = ds.sunLightIntensity;
    }
    if (moonLightRef.current) {
      moonLightRef.current.position
        .copy(camera.position)
        .addScaledVector(ds.moonDir, 60);
      moonLightRef.current.intensity = ds.moonLightIntensity;
    }
    if (ambientLightRef.current) {
      ambientLightRef.current.intensity = ds.ambientIntensity;
      ambientLightRef.current.color.copy(ds.ambientColor);
    }
    if (hemiLightRef.current) {
      hemiLightRef.current.intensity = ds.hemiIntensity;
      hemiLightRef.current.color.copy(ds.hemiSkyColor);
      hemiLightRef.current.groundColor.copy(ds.hemiGroundColor);
    }

    // Position Sky, Ground, Mountains, Sun & Moon around camera
    if (skyGroupRef.current) {
      skyGroupRef.current.position.set(camX, 0, camZ);
    }
    if (groundRef.current) {
      groundRef.current.position.set(camX, -0.02, camZ);
    }
    if (mountainGroupRef.current) {
      mountainGroupRef.current.position.set(camX, -0.5, camZ);
    }
    if (sunGroupRef.current) {
      sunGroupRef.current.position
        .set(camX, 0, camZ)
        .addScaledVector(ds.sunDir, 210);
      sunGroupRef.current.visible = ds.sunOpacity > 0.01;
      if (sunMatRef.current) sunMatRef.current.opacity = ds.sunOpacity * 0.95;
      if (sunHaloMatRef.current) sunHaloMatRef.current.opacity = ds.sunOpacity * 0.28;
    }
    if (moonGroupRef.current) {
      moonGroupRef.current.position
        .set(camX, 0, camZ)
        .addScaledVector(ds.moonDir, 205);
      moonGroupRef.current.visible = ds.moonOpacity > 0.01;
      if (moonMatRef.current) moonMatRef.current.opacity = ds.moonOpacity * 0.95;
      if (moonHaloMatRef.current) moonHaloMatRef.current.opacity = ds.moonOpacity * 0.25;
    }

    // 2. Wrap clickable 3D Flower instances when camera moves > 0.6 units
    const dxF = camX - lastFlowerWrapRef.current.x;
    const dzF = camZ - lastFlowerWrapRef.current.z;
    if (dxF * dxF + dzF * dzF > 0.36 && flowerRef.current) {
      lastFlowerWrapRef.current.x = camX;
      lastFlowerWrapRef.current.z = camZ;
      const { mat4, pos, quat, scale, up } = scratch;
      for (let i = 0; i < flowerInstances.length; i++) {
        const it = flowerInstances[i];
        const rx =
          ((((it.baseX - camX + HALF_PATCH) % PATCH_SIZE) + PATCH_SIZE) % PATCH_SIZE) -
          HALF_PATCH;
        const rz =
          ((((it.baseZ - camZ + HALF_PATCH) % PATCH_SIZE) + PATCH_SIZE) % PATCH_SIZE) -
          HALF_PATCH;
        const wx = camX + rx;
        const wz = camZ + rz;

        // Keep grassy clearing around dedicated friend flower (0, -2.1)
        const inClearing =
          isFriendSpecial && Math.hypot(wx, wz + 2.1) < 1.15;

        pos.set(wx, -0.015, wz);
        quat.setFromAxisAngle(up, it.rotY);
        if (inClearing) {
          scale.set(0, 0, 0);
        } else {
          scale.set(it.sx, it.sy, it.sx);
        }
        mat4.compose(pos, quat, scale);
        flowerRef.current.setMatrixAt(i, mat4);
      }
      flowerRef.current.instanceMatrix.needsUpdate = true;
      flowerRef.current.computeBoundingSphere();
    }

    // 3. Animate & wrap Flat-World Butterflies
    if (butterflyRef.current) {
      const { basis, right, fwd, pos, quat, scale, up } = scratch;
      for (let i = 0; i < butterflyStates.length; i++) {
        const b = butterflyStates[i];
        if (i === 0 && isButterflyPOV && !isTransitioning && povStateRef?.current) {
          pos.copy(povStateRef.current.position);
          fwd.copy(povStateRef.current.forward);
        } else if (isFriendSpecial && i >= 1 && i <= 5) {
          const orbitAngle = t * 1.45 + (i * Math.PI * 2) / 5;
          const orbitRadius = 0.55 + (i % 2) * 0.16;
          const orbitY = 0.65 + Math.sin(t * 2.5 + i) * 0.1;
          pos.set(
            Math.cos(orbitAngle) * orbitRadius,
            orbitY,
            -2.1 + Math.sin(orbitAngle) * orbitRadius
          );
          fwd.set(-Math.sin(orbitAngle), 0, Math.cos(orbitAngle)).normalize();
        } else {
          const turn = Math.sin(t * 0.8 + b.phase) * 0.85 * dt;
          const cosT = Math.cos(turn);
          const sinT = Math.sin(turn);
          const ndx = b.dirX * cosT - b.dirZ * sinT;
          const ndz = b.dirX * sinT + b.dirZ * cosT;
          b.dirX = ndx;
          b.dirZ = ndz;

          b.x += b.dirX * b.speed * dt;
          b.z += b.dirZ * b.speed * dt;

          // Wrap around camera within 36x36 box
          if (b.x - camX > 18) b.x -= 36;
          if (b.x - camX < -18) b.x += 36;
          if (b.z - camZ > 18) b.z -= 36;
          if (b.z - camZ < -18) b.z += 36;

          const bob = Math.sin(t * 3.1 + b.phase) * 0.08;
          pos.set(b.x, b.y + bob, b.z);
          fwd.set(b.dirX, 0, b.dirZ).normalize();
        }

        right.crossVectors(up, fwd).normalize();
        basis.makeBasis(right, up, fwd);
        quat.setFromRotationMatrix(basis);
        scale.setScalar(b.scale);
        basis.compose(pos, quat, scale);
        butterflyRef.current.setMatrixAt(i, basis);

        if (i === 0 && (!isButterflyPOV || isTransitioning) && povStateRef?.current) {
          povStateRef.current.normal.set(0, 1, 0);
          povStateRef.current.forward.copy(fwd);
          povStateRef.current.position.copy(pos);
        }
      }
      butterflyRef.current.instanceMatrix.needsUpdate = true;
    }

    if (auraRef.current) {
      auraRef.current.scale.setScalar(1 + Math.sin(t * 3.4) * 0.16);
    }
    if (sparklesRef.current) {
      sparklesRef.current.rotation.y = t * 0.9;
      sparklesRef.current.rotation.z = Math.sin(t * 1.4) * 0.25;
    }
  });

  const handleFlowerClick = (e) => {
    if (cameraState !== CAMERA_STATES.GROUND_WALK) return;
    if (e.delta > 6 || e.instanceId === undefined) return;
    e.stopPropagation();
    const item = flowerInstances[e.instanceId];
    if (!item) return;
    const meta = FLOWERS_BY_ID[item.flowerId];
    if (!meta) return;

    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    flowerRef.current.getMatrixAt(e.instanceId, m);
    p.setFromMatrixPosition(m);
    clickedFlowerPosRef.current = [p.x, 0.26, p.z];

    onSelectFlower?.({ ...meta, instanceId: e.instanceId });
  };

  const glowPos = useMemo(() => {
    if (!selectedFlower) return null;
    if (selectedFlower.isFriendSpecial) return [0, 0.36, -2.1];
    return clickedFlowerPosRef.current;
  }, [selectedFlower]);

  return (
    <group>
      {/* Dynamic 24-hour Sky & Celestial Lighting */}
      <ambientLight ref={ambientLightRef} intensity={0.45} color="#d8ecff" />
      <hemisphereLight
        ref={hemiLightRef}
        args={['#b8e2ff', '#355c2e', 0.5]}
      />
      <directionalLight ref={sunLightRef} intensity={0.85} color="#fff6e0" />
      <directionalLight ref={moonLightRef} intensity={0} color="#9ec5ff" />

      {/* Sky Dome + Night Stars */}
      <group ref={skyGroupRef}>
        <mesh raycast={() => null}>
          <sphereGeometry args={[280, 28, 18]} />
          <shaderMaterial
            ref={skyMatRef}
            side={THREE.BackSide}
            depthWrite={false}
            fog={false}
            uniforms={skyUniforms}
            vertexShader={`
              varying vec3 vLocalPos;
              void main() {
                vLocalPos = normalize(position);
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
              }
            `}
            fragmentShader={`
              uniform vec3 uZenith;
              uniform vec3 uHorizon;
              varying vec3 vLocalPos;
              void main() {
                float h = clamp(vLocalPos.y, 0.0, 1.0);
                vec3 col = mix(uHorizon, uZenith, pow(h, 0.58));
                gl_FragColor = vec4(col, 1.0);
              }
            `}
          />
        </mesh>

        <points geometry={starGeo} frustumCulled={false} raycast={() => null}>
          <shaderMaterial
            ref={starMatRef}
            uniforms={starUniforms}
            transparent
            depthWrite={false}
            fog={false}
            blending={THREE.AdditiveBlending}
            vertexShader={`
              attribute float aPhase;
              uniform float uTime;
              uniform float uPixelRatio;
              varying float vTwinkle;
              void main() {
                vTwinkle = 0.55 + 0.45 * sin(uTime * 1.6 + aPhase);
                vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                gl_PointSize = 2.2 * uPixelRatio;
                gl_Position = projectionMatrix * mvPosition;
              }
            `}
            fragmentShader={`
              uniform float uOpacity;
              varying float vTwinkle;
              void main() {
                float d = length(gl_PointCoord - vec2(0.5));
                if (d > 0.5) discard;
                float a = pow(1.0 - d * 2.0, 2.0) * vTwinkle * uOpacity;
                gl_FragColor = vec4(0.92, 0.95, 1.0, a);
              }
            `}
          />
        </points>
      </group>

      {/* Soft Sun Disc + Gentle Halo */}
      <group ref={sunGroupRef}>
        <mesh raycast={() => null}>
          <sphereGeometry args={[7.5, 16, 16]} />
          <meshBasicMaterial
            ref={sunMatRef}
            color="#fff3cc"
            transparent
            opacity={0.95}
            fog={false}
            toneMapped={false}
          />
        </mesh>
        <mesh raycast={() => null}>
          <sphereGeometry args={[14, 16, 16]} />
          <meshBasicMaterial
            ref={sunHaloMatRef}
            color="#ffd993"
            transparent
            opacity={0.28}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            fog={false}
          />
        </mesh>
      </group>

      {/* Serene Night Moon + Soft Halo */}
      <group ref={moonGroupRef}>
        <mesh raycast={() => null}>
          <sphereGeometry args={[6.2, 16, 16]} />
          <meshBasicMaterial
            ref={moonMatRef}
            color="#eef4ff"
            transparent
            opacity={0}
            fog={false}
            toneMapped={false}
          />
        </mesh>
        <mesh raycast={() => null}>
          <sphereGeometry args={[12, 16, 16]} />
          <meshBasicMaterial
            ref={moonHaloMatRef}
            color="#a5c4ff"
            transparent
            opacity={0}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            fog={false}
          />
        </mesh>
      </group>

      {/* Infinite Flat Ground Plane */}
      <mesh
        ref={groundRef}
        rotation={[-Math.PI / 2, 0, 0]}
        material={groundMaterial}
        receiveShadow={false}
      >
        <circleGeometry args={[240, 48]} />
      </mesh>

      {/* Distant 360° Layered Horizon Mountains */}
      <group ref={mountainGroupRef}>
        <mesh geometry={innerMountainGeo} raycast={() => null}>
          <meshStandardMaterial
            vertexColors
            roughness={0.95}
            metalness={0.0}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh geometry={outerMountainGeo} raycast={() => null}>
          <meshStandardMaterial
            vertexColors
            roughness={0.98}
            metalness={0.0}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>

      {/* Wrapping Grass, Botanical Sprites, Clickable 3D Flowers */}
      <instancedMesh
        ref={grassRef}
        args={[grassGeo, grassMat, QUALITY.flatGrassCount]}
        frustumCulled={false}
        raycast={() => null}
      />

      <instancedMesh
        ref={spriteRef}
        args={[spriteGeo, spriteMat, QUALITY.flatSpriteCount]}
        frustumCulled={false}
        raycast={() => null}
      />

      <instancedMesh
        ref={flowerRef}
        args={[flowerGeo, flowerMat, flowerInstances.length]}
        onClick={handleFlowerClick}
        frustumCulled={false}
      />

      {/* Dedicated Friend Flower in Grassy Clearing */}
      {isFriendSpecial && friendFlowerMat && (
        <mesh
          geometry={flowerGeo}
          material={friendFlowerMat}
          position={[0, -0.015, -2.1]}
          scale={[1.85, 2.05, 1.85]}
          raycast={() => null}
        />
      )}

      {/* Selected / Dedicated Flower Magical Glow Overlay */}
      {selectedFlower && glowPos && (
        <group position={glowPos}>
          <pointLight
            color={selectedFlower.color}
            intensity={2.4}
            distance={2.6}
            decay={2}
          />
          <mesh ref={auraRef} raycast={() => null}>
            <sphereGeometry args={[0.16, 16, 16]} />
            <meshBasicMaterial
              color={selectedFlower.color}
              transparent
              opacity={0.42}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>

          {isFriendSpecial && (
            <group ref={sparklesRef}>
              {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => {
                const angle = (idx / 8) * Math.PI * 2;
                const r = 0.24 + (idx % 2) * 0.08;
                const y = ((idx % 3) - 1) * 0.09;
                return (
                  <mesh
                    key={idx}
                    position={[Math.cos(angle) * r, y, Math.sin(angle) * r]}
                    raycast={() => null}
                  >
                    <octahedronGeometry args={[0.02, 0]} />
                    <meshBasicMaterial
                      color={idx % 2 === 0 ? '#fde047' : '#67e8f9'}
                      toneMapped={false}
                    />
                  </mesh>
                );
              })}
            </group>
          )}
        </group>
      )}

      {/* Flat-World Butterflies */}
      <instancedMesh
        ref={butterflyRef}
        args={[butterflyGeo, butterflyMat, butterflyStates.length]}
        frustumCulled={false}
        raycast={() => null}
      />

      {/* Night Fireflies (Jugnu) */}
      <points geometry={fireflyGeo} frustumCulled={false} raycast={() => null}>
        <shaderMaterial
          ref={fireflyMatRef}
          uniforms={fireflyUniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          vertexShader={`
            attribute float aPhase;
            attribute float aScale;
            uniform float uTime;
            uniform vec2 uCamXZ;
            uniform float uPixelRatio;
            varying float vGlow;
            void main() {
              vec2 rel = mod(position.xz - uCamXZ + 22.0, 44.0) - 22.0;
              vec3 wPos = vec3(
                uCamXZ.x + rel.x + sin(uTime * 0.7 + aPhase) * 0.65,
                position.y + sin(uTime * 1.15 + aPhase * 1.3) * 0.28,
                uCamXZ.y + rel.y + cos(uTime * 0.65 + aPhase * 0.9) * 0.65
              );
              vGlow = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 2.4 + aPhase * 2.1), 2.0);
              vec4 mvPosition = modelViewMatrix * vec4(wPos, 1.0);
              gl_PointSize = aScale * 5.2 * uPixelRatio * (18.0 / max(2.0, -mvPosition.z));
              gl_Position = projectionMatrix * mvPosition;
            }
          `}
          fragmentShader={`
            uniform float uOpacity;
            varying float vGlow;
            void main() {
              float d = length(gl_PointCoord - vec2(0.5));
              if (d > 0.5) discard;
              float core = pow(1.0 - d * 2.0, 1.8);
              vec3 col = mix(vec3(0.75, 0.98, 0.38), vec3(1.0, 0.95, 0.55), core);
              gl_FragColor = vec4(col, core * vGlow * uOpacity);
            }
          `}
        />
      </points>
    </group>
  );
}
