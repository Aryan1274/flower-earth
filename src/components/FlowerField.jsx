import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FLOWERS_BY_ID } from '../data/flowersData';
import { CAMERA_STATES } from '../utils/constants';
import { getFlowerAtlasTexture } from '../utils/flowerAtlas';
import { createBotanicalCrossGeometry } from '../utils/flowerGenerator';
import { generateMixedFlowerInstances } from '../utils/flowerInstances';

export default function FlowerField({
  cameraState,
  flowerData,
  selectedFlower,
  onSelectFlower,
}) {
  const timeUniform = useMemo(() => ({ value: 0 }), []);
  const atlas = useMemo(() => getFlowerAtlasTexture(), []);
  const geometry = useMemo(() => createBotanicalCrossGeometry(), []);
  const fallbackData = useMemo(
    () => (flowerData ? null : generateMixedFlowerInstances()),
    [flowerData]
  );
  const { instances } = flowerData || fallbackData;

  const meshRef = useRef(null);
  const auraRef = useRef(null);
  const sparklesRef = useRef(null);

  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      map: atlas,
      alphaTest: 0.32,
      roughness: 0.56,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = timeUniform;
      shader.vertexShader =
        `uniform float uTime;\n` +
        `attribute vec2 aTileOffset;\n` +
        `attribute vec3 aPetalColor;\n` +
        `varying vec2 vTileOffset;\n` +
        `varying vec3 vPetalColor;\n` +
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
            float phase = instOrigin.x * 2.4 + instOrigin.y * 1.9 + instOrigin.z * 2.7;
            transformed.x += sin(uTime * 1.85 + phase) * 0.011 * swayMask;
            transformed.z += cos(uTime * 1.55 + phase * 1.2) * 0.01 * swayMask;
            `
          );

      shader.fragmentShader =
        `varying vec2 vTileOffset;\n` +
        `varying vec3 vPetalColor;\n` +
        shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
            #include <map_fragment>
            // Neutral-white painted petals get tinted by vPetalColor; green stems & golden centers stay natural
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
            totalEmissiveRadiance += diffuseColor.rgb * 0.22 + vPetalColor * ePetal * 0.14;
            `
          );
    };
    mat.customProgramCacheKey = () => 'flower-atlas-carpet-v1';
    return mat;
  }, [atlas, timeUniform]);

  // Populate single InstancedMesh with ~30,000 flowers
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || !instances || instances.length === 0) return;

    const tileOffsets = new Float32Array(instances.length * 2);
    const petalColors = new Float32Array(instances.length * 3);

    for (let i = 0; i < instances.length; i++) {
      const item = instances[i];
      mesh.setMatrixAt(i, item.matrix);
      tileOffsets[i * 2] = item.tileUV[0];
      tileOffsets[i * 2 + 1] = item.tileUV[1];
      petalColors[i * 3] = item.color.r;
      petalColors[i * 3 + 1] = item.color.g;
      petalColors[i * 3 + 2] = item.color.b;
    }

    geometry.setAttribute(
      'aTileOffset',
      new THREE.InstancedBufferAttribute(tileOffsets, 2)
    );
    geometry.setAttribute(
      'aPetalColor',
      new THREE.InstancedBufferAttribute(petalColors, 3)
    );
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [instances, geometry]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    timeUniform.value = t;
    if (auraRef.current) {
      const pulse = 1 + Math.sin(t * 3.4) * 0.14;
      auraRef.current.scale.setScalar(pulse);
    }
    if (sparklesRef.current) {
      sparklesRef.current.rotation.y = t * 0.9;
      sparklesRef.current.rotation.z = Math.sin(t * 1.4) * 0.25;
    }
  });

  const canSelect =
    cameraState === CAMERA_STATES.ORBIT ||
    cameraState === CAMERA_STATES.GROUND_WALK;

  const handleFlowerClick = (e) => {
    if (!canSelect) return;
    if (e.delta > 6) return;
    if (e.instanceId === undefined) return;
    e.stopPropagation();

    const item = instances[e.instanceId];
    if (!item) return;

    const meta = FLOWERS_BY_ID[item.flowerId];
    if (!meta) return;

    onSelectFlower?.({
      ...meta,
      instanceId: e.instanceId,
    });
  };

  // Compute transform for the selected flower's magical glow overlay
  const highlightTransform = useMemo(() => {
    if (!selectedFlower || selectedFlower.instanceId === undefined) {
      return null;
    }
    const item = instances[selectedFlower.instanceId];
    if (!item) return null;

    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    item.matrix.decompose(pos, quat, scale);

    const normal = pos.clone().normalize();
    const bloomPos = pos.clone().addScaledVector(normal, 0.22);

    return {
      position: [pos.x, pos.y, pos.z],
      quaternion: [quat.x, quat.y, quat.z, quat.w],
      scale: [scale.x * 1.18, scale.y * 1.18, scale.z * 1.18],
      bloomPos: [bloomPos.x, bloomPos.y, bloomPos.z],
    };
  }, [selectedFlower, instances]);

  return (
    <group>
      <instancedMesh
        ref={meshRef}
        args={[geometry, material, instances.length]}
        onClick={handleFlowerClick}
        frustumCulled={false}
      />

      {/* Selected Flower Magical Glow Overlay */}
      {selectedFlower && highlightTransform && (
        <group position={highlightTransform.bloomPos}>
          <pointLight
            color={selectedFlower.color}
            intensity={2.2}
            distance={2.2}
            decay={2}
          />
          <mesh ref={auraRef} raycast={() => null}>
            <sphereGeometry args={[0.13, 16, 16]} />
            <meshBasicMaterial
              color={selectedFlower.color}
              transparent
              opacity={0.36}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>

          {selectedFlower.isFriendSpecial && (
            <group ref={sparklesRef}>
              {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => {
                const angle = (idx / 8) * Math.PI * 2;
                const r = 0.18 + (idx % 2) * 0.06;
                const y = ((idx % 3) - 1) * 0.07;
                return (
                  <mesh
                    key={idx}
                    position={[Math.cos(angle) * r, y, Math.sin(angle) * r]}
                    raycast={() => null}
                  >
                    <octahedronGeometry args={[0.015, 0]} />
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
    </group>
  );
}
