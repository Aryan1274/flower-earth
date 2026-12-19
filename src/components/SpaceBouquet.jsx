import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FLOWERS_DATA } from '../data/flowersData';
import { getArchetypeTileUV, getFlowerAtlasTexture } from '../utils/flowerAtlas';
import { createBotanicalCrossGeometry } from '../utils/flowerGenerator';

export const BOUQUET_ORIGIN = new THREE.Vector3(0, 1.8, 22);

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export default function SpaceBouquet({ active, bouquetKey }) {
  const groupRef = useRef(null);
  const meshRef = useRef(null);
  const elapsedRef = useRef(0);

  const atlas = useMemo(() => getFlowerAtlasTexture(), []);
  const geometry = useMemo(() => createBotanicalCrossGeometry(), []);

  // Build 100 bouquet slots — one for every single variety in FLOWERS_DATA
  const slots = useMemo(() => {
    const count = FLOWERS_DATA.length;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const up = new THREE.Vector3(0, 1, 0);

    return FLOWERS_DATA.map((flower, i) => {
      // Dome-shaped bouquet arrangement (top hemisphere + slight collar)
      const t = (i + 0.5) / count;
      const phi = Math.acos(1 - t * 0.72); // 0 .. ~74 deg cone dome
      const theta = goldenAngle * i;

      const normal = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta),
        Math.cos(phi),
        Math.sin(phi) * Math.sin(theta)
      ).normalize();

      const radius = 0.88 + (i % 3) * 0.08;
      const targetPos = normal.clone().multiplyScalar(radius);
      // Shift dome up slightly so stem base meets ribbon wrap
      targetPos.y += 0.15;

      const alignQuat = new THREE.Quaternion().setFromUnitVectors(up, normal);
      const spinQuat = new THREE.Quaternion().setFromAxisAngle(up, i * 0.9);
      alignQuat.multiply(spinQuat);

      // Start position below/behind (flying up from the Flower Earth)
      const startPos = new THREE.Vector3(
        Math.cos(theta) * 3.5,
        -4.5 - (i % 5) * 0.6,
        -7.0 - (i % 4) * 1.2
      );

      return {
        flower,
        targetPos,
        startPos,
        quat: alignQuat,
        scale: (1.25 + (i % 3) * 0.16) * (flower.scale || 1.0),
        tileUV: getArchetypeTileUV(flower.archetype),
        color: new THREE.Color(flower.color),
        delay: i * 0.032, // Staggered 1-by-1 assembly (~3.2s total)
      };
    });
  }, []);

  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      map: atlas,
      alphaTest: 0.32,
      roughness: 0.45,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });

    mat.onBeforeCompile = (shader) => {
      shader.vertexShader =
        `attribute vec2 aTileOffset;\n` +
        `attribute vec3 aPetalColor;\n` +
        `varying vec3 vPetalColor;\n` +
        shader.vertexShader.replace(
          '#include <uv_vertex>',
          `
          #include <uv_vertex>
          vPetalColor = aPetalColor;
          #ifdef USE_MAP
            vMapUv = vMapUv + aTileOffset;
          #endif
          `
        );

      shader.fragmentShader =
        `varying vec3 vPetalColor;\n` +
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
            totalEmissiveRadiance += diffuseColor.rgb * 0.32;
            `
          );
    };
    mat.customProgramCacheKey = () => 'space-bouquet-100-v1';
    return mat;
  }, [atlas]);

  useEffect(() => {
    elapsedRef.current = 0;
  }, [active, bouquetKey]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const tileOffsets = new Float32Array(slots.length * 2);
    const petalColors = new Float32Array(slots.length * 3);

    slots.forEach((s, i) => {
      tileOffsets[i * 2] = s.tileUV[0];
      tileOffsets[i * 2 + 1] = s.tileUV[1];
      petalColors[i * 3] = s.color.r;
      petalColors[i * 3 + 1] = s.color.g;
      petalColors[i * 3 + 2] = s.color.b;
    });

    geometry.setAttribute(
      'aTileOffset',
      new THREE.InstancedBufferAttribute(tileOffsets, 2)
    );
    geometry.setAttribute(
      'aPetalColor',
      new THREE.InstancedBufferAttribute(petalColors, 3)
    );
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

    // Gentle floating & slow rotation of the assembled bouquet
    groupRef.current.rotation.y = elapsed * 0.22;
    groupRef.current.position.y =
      BOUQUET_ORIGIN.y + Math.sin(elapsed * 1.4) * 0.08;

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
        // Subtle spiral arc during flight
        if (clamped < 1) {
          const arc = Math.sin(clamped * Math.PI) * 0.85;
          pos.x += Math.cos(i * 1.3 + clamped * 4) * arc;
          pos.y += arc * 0.4;
        }
        scale.setScalar(s.scale * easedScale);
        mat.compose(pos, s.quat, scale);
      }
      meshRef.current.setMatrixAt(i, mat);
    }

    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  if (!active) return null;

  return (
    <group ref={groupRef} position={[BOUQUET_ORIGIN.x, BOUQUET_ORIGIN.y, BOUQUET_ORIGIN.z]}>
      <pointLight color="#fde68a" intensity={2.4} distance={10} decay={2} />
      <pointLight color="#f472b6" intensity={1.6} distance={8} decay={2} position={[1.5, 1, 1.5]} />

      <instancedMesh
        ref={meshRef}
        args={[geometry, material, slots.length]}
        frustumCulled={false}
        raycast={() => null}
      />

      {/* Glowing Bouquet Ribbon & Stem Wrap Cone */}
      <mesh position={[0, -0.35, 0]} raycast={() => null}>
        <coneGeometry args={[0.92, 1.25, 24, 1, true]} />
        <meshStandardMaterial
          color="#f472b6"
          emissive="#be185d"
          emissiveIntensity={0.45}
          roughness={0.35}
          metalness={0.2}
          transparent
          opacity={0.82}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh position={[0, -0.22, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
        <torusGeometry args={[0.68, 0.045, 10, 32]} />
        <meshStandardMaterial
          color="#fde047"
          emissive="#f59e0b"
          emissiveIntensity={0.8}
          roughness={0.25}
          metalness={0.5}
        />
      </mesh>
    </group>
  );
}
