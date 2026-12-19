import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import atlasMeta from '../data/gardenAtlas.json';

// Positioned to the right of Earth so Earth sits on the left and GitHub flowers + Message sit on the right
export const BOUQUET_CAMERA_POS = new THREE.Vector3(24, 5, 76);
export const BOUQUET_CAMERA_TARGET = new THREE.Vector3(21, 1.5, 0);
export const BOUQUET_CLUSTER_POS = new THREE.Vector3(38, 6.5, 18);

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function createCrossPlane() {
  const p1 = new THREE.PlaneGeometry(1, 1, 1, 2);
  p1.translate(0, 0.5, 0);
  const p2 = new THREE.PlaneGeometry(1, 1, 1, 2);
  p2.translate(0, 0.5, 0);
  p2.rotateY(Math.PI * 0.45);
  const merged = mergeGeometries([p1.toNonIndexed(), p2.toNonIndexed()], false);
  merged.computeVertexNormals();
  return merged;
}

/**
 * Displays all flower & leaf varieties from the GitHub repo (public/garden/atlas.webp)
 * in their full original colors, animating in one-by-one above the Message card on the right.
 */
export default function SpaceBouquet({ active, bouquetKey }) {
  const groupRef = useRef(null);
  const meshRef = useRef(null);
  const elapsedRef = useRef(0);

  const texture = useLoader(THREE.TextureLoader, '/garden/atlas.webp');
  const geometry = useMemo(() => createCrossPlane(), []);

  useEffect(() => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
  }, [texture]);

  // Arrange all 17 GitHub repo flower/leaf varieties in a lush floating arrangement on the right
  const slots = useMemo(() => {
    const sprites = atlasMeta.sprites;
    const W = atlasMeta.width;
    const H = atlasMeta.height;
    const count = sprites.length;
    const up = new THREE.Vector3(0, 1, 0);

    return sprites.map((sp, i) => {
      const cols = 6;
      const col = i % cols;
      const row = Math.floor(i / cols);

      // Gentle arc arrangement above the right-side message box
      const tx = (col - (cols - 1) * 0.5) * 3.1 + ((row % 2) * 0.8 - 0.4);
      const ty = (1 - row) * 2.9 + Math.cos((col - 2.5) * 0.4) * 1.1;
      const tz = Math.sin(i * 1.1) * 2.2;

      const targetPos = new THREE.Vector3(tx, ty, tz);
      const startPos = new THREE.Vector3(-28, -6 + (i % 4) * 2.5, -14);

      const tilt = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 0, 1),
        Math.sin(i * 1.7) * 0.18
      );
      const spin = new THREE.Quaternion().setFromAxisAngle(up, i * 0.45);
      const quat = tilt.multiply(spin);

      const aspect = sp.w / sp.h;
      const hScale = sp.kind === 'head' ? 3.2 : 4.2;

      const u0 = sp.x / W;
      const uW = sp.w / W;
      const v0 = 1 - (sp.y + sp.h) / H;
      const vH = sp.h / H;

      return {
        targetPos,
        startPos,
        quat,
        scale: new THREE.Vector3(hScale * aspect, hScale, hScale * aspect),
        uvRect: [u0, v0, uW, vH],
        delay: i * 0.11, // Staggered 1-by-1 pop-in
      };
    });
  }, []);

  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      alphaTest: 0.35,
      roughness: 0.45,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });

    mat.onBeforeCompile = (shader) => {
      shader.vertexShader =
        `attribute vec4 aUvRect;\n` +
        shader.vertexShader.replace(
          '#include <uv_vertex>',
          `
          #include <uv_vertex>
          #ifdef USE_MAP
            vMapUv = aUvRect.xy + vMapUv * aUvRect.zw;
          #endif
          `
        );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
        #include <emissivemap_fragment>
        // Keep full original photographic colors glowing softly in space
        totalEmissiveRadiance += diffuseColor.rgb * 0.42;
        `
      );
    };
    mat.customProgramCacheKey = () => 'space-github-flowers-v2';
    return mat;
  }, [texture]);

  useEffect(() => {
    elapsedRef.current = 0;
  }, [active, bouquetKey]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const rects = new Float32Array(slots.length * 4);
    slots.forEach((s, i) => {
      rects[i * 4] = s.uvRect[0];
      rects[i * 4 + 1] = s.uvRect[1];
      rects[i * 4 + 2] = s.uvRect[2];
      rects[i * 4 + 3] = s.uvRect[3];
    });
    geometry.setAttribute('aUvRect', new THREE.InstancedBufferAttribute(rects, 4));
  }, [slots, geometry]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  const scratch = useMemo(
    () => ({
      pos: new THREE.Vector3(),
      scale: new THREE.Vector3(),
      mat: new THREE.Matrix4(),
    }),
    []
  );

  useFrame((_, delta) => {
    if (!active || !meshRef.current || !groupRef.current) return;
    elapsedRef.current += Math.min(delta, 0.05);
    const elapsed = elapsedRef.current;

    groupRef.current.position.y =
      BOUQUET_CLUSTER_POS.y + Math.sin(elapsed * 1.3) * 0.35;

    const { pos, scale, mat } = scratch;
    const flyDuration = 0.75;

    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      const localT = (elapsed - s.delay) / flyDuration;

      if (localT <= 0) {
        scale.set(0, 0, 0);
        mat.compose(s.startPos, s.quat, scale);
      } else {
        const clamped = Math.min(1, localT);
        const easedPos = 1 - Math.pow(1 - clamped, 3);
        const easedScale = easeOutBack(clamped);

        pos.lerpVectors(s.startPos, s.targetPos, easedPos);
        if (clamped < 1) {
          pos.y += Math.sin(clamped * Math.PI) * 3.0;
        }
        scale.copy(s.scale).multiplyScalar(easedScale);
        mat.compose(pos, s.quat, scale);
      }
      meshRef.current.setMatrixAt(i, mat);
    }

    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  if (!active) return null;

  return (
    <group
      ref={groupRef}
      position={[
        BOUQUET_CLUSTER_POS.x,
        BOUQUET_CLUSTER_POS.y,
        BOUQUET_CLUSTER_POS.z,
      ]}
    >
      <pointLight color="#fff7ed" intensity={2.2} distance={35} decay={1.5} />
      <instancedMesh
        ref={meshRef}
        args={[geometry, material, slots.length]}
        frustumCulled={false}
        raycast={() => null}
      />
    </group>
  );
}
