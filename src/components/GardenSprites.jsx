import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import atlasMeta from '../data/gardenAtlas.json';
import { QUALITY } from '../utils/deviceTier';
import { getSurfaceRadius } from '../utils/earthTexture';
import { getFriendClearingNormals } from '../utils/flowerInstances';

const SPRITE_COUNT = QUALITY.globeSpriteCount;
const CLEARING_COS = Math.cos(0.055);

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

function createCrossCardGeo() {
  const p1 = new THREE.PlaneGeometry(1, 1, 1, 2);
  p1.translate(0, 0.5, 0);
  const p2 = new THREE.PlaneGeometry(1, 1, 1, 2);
  p2.translate(0, 0.5, 0);
  p2.rotateY(Math.PI * 0.5);
  const merged = mergeGeometries([p1.toNonIndexed(), p2.toNonIndexed()], false);
  merged.computeVertexNormals();
  return merged;
}

export default function GardenSprites() {
  const meshRef = useRef(null);
  const timeUniform = useMemo(() => ({ value: 0 }), []);
  const texture = useLoader(THREE.TextureLoader, '/garden/atlas.webp');
  const geometry = useMemo(() => createCrossCardGeo(), []);

  useEffect(() => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = QUALITY.anisotropy;
    texture.needsUpdate = true;
  }, [texture]);

  const { matrices, uvRects } = useMemo(() => {
    const rand = mulberry32(77331);
    const mats = [];
    const rects = new Float32Array(SPRITE_COUNT * 4);

    // Filter to full plants, leaves, and tall blooms from gardenAtlas.json
    const sprites = atlasMeta.sprites.filter(
      (s) => s.kind === 'plant' || s.kind === 'leaf' || s.kind === 'head'
    );
    const W = atlasMeta.width;
    const H = atlasMeta.height;

    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const up = new THREE.Vector3(0, 1, 0);
    const normal = new THREE.Vector3();
    const pos = new THREE.Vector3();
    const alignQuat = new THREE.Quaternion();
    const spinQuat = new THREE.Quaternion();
    const scaleVec = new THREE.Vector3();
    const clearings = getFriendClearingNormals();

    for (let i = 0; i < SPRITE_COUNT; i++) {
      const y = 1 - ((i + rand() * 0.92) / SPRITE_COUNT) * 2;
      const rAtY = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i + (rand() - 0.5) * 0.25;

      const nx = Math.cos(theta) * rAtY;
      const ny = y;
      const nz = Math.sin(theta) * rAtY;

      // Keep clearings around dedicated friend flowers open
      let skip = false;
      for (let c = 0; c < clearings.length; c++) {
        const cn = clearings[c];
        if (nx * cn.x + ny * cn.y + nz * cn.z > CLEARING_COS) {
          skip = true;
          break;
        }
      }
      if (skip) {
        rects[i * 4] = 0;
        rects[i * 4 + 1] = 0;
        rects[i * 4 + 2] = 0;
        rects[i * 4 + 3] = 0;
        mats.push(new THREE.Matrix4().makeScale(0, 0, 0));
        continue;
      }

      normal.set(nx, ny, nz).normalize();
      const surfaceR = getSurfaceRadius(nx, ny, nz);
      pos.copy(normal).multiplyScalar(surfaceR - 0.018);

      alignQuat.setFromUnitVectors(up, normal);
      spinQuat.setFromAxisAngle(up, rand() * Math.PI * 2);
      alignQuat.multiply(spinQuat);

      const sp = sprites[Math.floor(rand() * sprites.length)];
      const aspect = sp.w / sp.h;
      const sizeBoost = QUALITY.isMobile ? 1.18 : 1.0;
      const baseH =
        (sp.kind === 'head'
          ? 0.42 + rand() * 0.22
          : 0.68 + rand() * 0.42) * sizeBoost;
      scaleVec.set(baseH * aspect, baseH, baseH * aspect);

      mats.push(new THREE.Matrix4().compose(pos, alignQuat, scaleVec));

      // Canvas-style top-left y -> WebGL UV bottom-left v (flipY = true)
      const u0 = sp.x / W;
      const uW = sp.w / W;
      const v0 = 1 - (sp.y + sp.h) / H;
      const vH = sp.h / H;
      rects[i * 4] = u0;
      rects[i * 4 + 1] = v0;
      rects[i * 4 + 2] = uW;
      rects[i * 4 + 3] = vH;
    }

    return { matrices: mats, uvRects: rects };
  }, []);

  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      alphaTest: 0.38,
      roughness: 0.58,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = timeUniform;
      shader.vertexShader =
        `uniform float uTime;\n` +
        `attribute vec4 aUvRect;\n` +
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
            float swayMask = max(0.0, position.y) * 1.4;
            #ifdef USE_INSTANCING
              vec3 gOrig = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
            #else
              vec3 gOrig = vec3(0.0);
            #endif
            float ph = gOrig.x * 1.6 + gOrig.y * 1.4 + gOrig.z * 1.9;
            transformed.x += sin(uTime * 1.7 + ph) * 0.045 * swayMask;
            transformed.z += cos(uTime * 1.45 + ph * 1.1) * 0.04 * swayMask;
            `
          );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
        #include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * 0.22;
        `
      );
    };
    mat.customProgramCacheKey = () => 'garden-photo-sprites-v1';
    return mat;
  }, [texture, timeUniform]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    for (let i = 0; i < matrices.length; i++) {
      mesh.setMatrixAt(i, matrices[i]);
    }
    geometry.setAttribute(
      'aUvRect',
      new THREE.InstancedBufferAttribute(uvRects, 4)
    );
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [matrices, uvRects, geometry]);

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
      args={[geometry, material, SPRITE_COUNT]}
      frustumCulled={false}
      raycast={() => null}
    />
  );
}
