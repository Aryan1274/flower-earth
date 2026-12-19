import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import atlasMeta from '../data/gardenAtlas.json';

// Left: Earth at (0,0,0); Right: GitHub repo flowers above the bottom-right Message card
export const BOUQUET_CAMERA_POS = new THREE.Vector3(24, 5, 76);
export const BOUQUET_CAMERA_TARGET = new THREE.Vector3(21, 1.5, 0);
export const BOUQUET_CLUSTER_POS = new THREE.Vector3(38, 10.5, 24);

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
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

  useEffect(() => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
  }, [texture]);

  // Arrange all 17 GitHub repo flower/leaf varieties in a large, clear floating grid on the right
  const slots = useMemo(() => {
    const sprites = atlasMeta.sprites;
    const W = atlasMeta.width;
    const H = atlasMeta.height;

    return sprites.map((sp, i) => {
      const cols = 6;
      const col = i % cols;
      const row = Math.floor(i / cols);

      // Wide, non-overlapping showcase grid above the right-side message card
      const tx = (col - (cols - 1) * 0.5) * 4.4 + ((row % 2) * 0.9 - 0.45);
      const ty = (1 - row) * 4.3 + Math.cos((col - 2.5) * 0.35) * 0.8;
      const tz = (row - 1) * 1.2 + Math.sin(i * 1.1) * 1.0;

      const targetPos = new THREE.Vector3(tx, ty, tz);
      const startPos = new THREE.Vector3(-32, -8 + (i % 4) * 3.0, -16);

      const tilt = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 0, 1),
        Math.sin(i * 1.7) * 0.14
      );

      const aspect = sp.w / sp.h;
      const hScale = sp.kind === 'head' ? 4.4 : 5.6;

      const u0 = sp.x / W;
      const uW = sp.w / W;
      const v0 = 1 - (sp.y + sp.h) / H;
      const vH = sp.h / H;

      return {
        targetPos,
        startPos,
        quat: tilt,
        scale: new THREE.Vector3(hScale * aspect, hScale, 1),
        uvRect: [u0, v0, uW, vH],
        delay: i * 0.1,
      };
    });
  }, []);

  // Attach aUvRect directly onto geometry so it is always ready even before active=true
  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1, 1, 1);
    const rects = new Float32Array(slots.length * 4);
    slots.forEach((s, i) => {
      rects[i * 4] = s.uvRect[0];
      rects[i * 4 + 1] = s.uvRect[1];
      rects[i * 4 + 2] = s.uvRect[2];
      rects[i * 4 + 3] = s.uvRect[3];
    });
    geo.setAttribute('aUvRect', new THREE.InstancedBufferAttribute(rects, 4));
    return geo;
  }, [slots]);

  const material = useMemo(() => {
    const mat = new THREE.MeshBasicMaterial({
      map: texture,
      alphaTest: 0.3,
      side: THREE.DoubleSide,
      toneMapped: false,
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
    };
    mat.customProgramCacheKey = () => 'space-github-flowers-v3';
    return mat;
  }, [texture]);

  useEffect(() => {
    elapsedRef.current = 0;
  }, [active, bouquetKey]);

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
    const flyDuration = 0.72;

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
      <instancedMesh
        ref={meshRef}
        args={[geometry, material, slots.length]}
        frustumCulled={false}
        raycast={() => null}
      />
    </group>
  );
}
