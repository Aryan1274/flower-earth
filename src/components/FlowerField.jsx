import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FLOWERS_BY_ID, FLOWERS_DATA } from '../data/flowersData';
import { CAMERA_STATES } from '../utils/constants';
import { generateAllFlowerGeometries } from '../utils/flowerGenerator';
import { generateMixedFlowerInstances } from '../utils/flowerInstances';

export default function FlowerField({
  cameraState,
  buckets: externalBuckets,
  selectedFlower,
  onSelectFlower,
}) {
  const timeUniform = useMemo(() => ({ value: 0 }), []);
  const geometries = useMemo(() => generateAllFlowerGeometries(), []);
  const fallbackBuckets = useMemo(
    () => (externalBuckets ? null : generateMixedFlowerInstances()),
    [externalBuckets]
  );
  const buckets = externalBuckets || fallbackBuckets;
  const meshRefs = useRef({});
  const auraRef = useRef(null);
  const sparklesRef = useRef(null);

  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.62,
      metalness: 0.04,
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = timeUniform;
      shader.vertexShader =
        `uniform float uTime;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          float swayMask = max(0.0, position.y) * 4.5;
          #ifdef USE_INSTANCING
            vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          #else
            vec3 instOrigin = vec3(0.0);
          #endif
          float phase = instOrigin.x * 2.4 + instOrigin.y * 1.9 + instOrigin.z * 2.7;
          transformed.x += sin(uTime * 1.85 + phase) * 0.009 * swayMask;
          transformed.z += cos(uTime * 1.55 + phase * 1.2) * 0.008 * swayMask;
          `
        );
    };
    mat.customProgramCacheKey = () => 'flower-wind-sway-v1';
    return mat;
  }, [timeUniform]);

  useEffect(() => {
    FLOWERS_DATA.forEach((flower) => {
      const mesh = meshRefs.current[flower.id];
      const matrices = buckets[flower.id];
      if (!mesh || !matrices) return;
      for (let i = 0; i < matrices.length; i++) {
        mesh.setMatrixAt(i, matrices[i]);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    });
  }, [buckets]);

  useEffect(() => {
    return () => {
      Object.values(geometries).forEach((g) => g.dispose());
      material.dispose();
    };
  }, [geometries, material]);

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

  const handleFlowerClick = (flowerId) => (e) => {
    if (!canSelect) return;
    // Ignore drag gestures; only trigger on tap/click
    if (e.delta > 6) return;
    if (e.instanceId === undefined) return;
    e.stopPropagation();

    const meta = FLOWERS_BY_ID[flowerId];
    if (!meta) return;

    onSelectFlower?.({
      ...meta,
      instanceId: e.instanceId,
    });
  };

  // Compute transform for the selected flower's magical glow overlay
  const highlightTransform = useMemo(() => {
    if (!selectedFlower || selectedFlower.instanceId === undefined) return null;
    const mat = buckets[selectedFlower.id]?.[selectedFlower.instanceId];
    if (!mat) return null;

    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    mat.decompose(pos, quat, scale);

    const normal = pos.clone().normalize();
    const bloomPos = pos.clone().addScaledVector(normal, 0.14);

    return {
      position: [pos.x, pos.y, pos.z],
      quaternion: [quat.x, quat.y, quat.z, quat.w],
      scale: [scale.x * 1.18, scale.y * 1.18, scale.z * 1.18],
      bloomPos: [bloomPos.x, bloomPos.y, bloomPos.z],
    };
  }, [selectedFlower, buckets]);

  return (
    <group>
      {FLOWERS_DATA.map((flower) => {
        const count = buckets[flower.id].length;
        if (count === 0) return null;
        return (
          <instancedMesh
            key={flower.id}
            ref={(el) => {
              meshRefs.current[flower.id] = el;
            }}
            args={[geometries[flower.id], material, count]}
            onClick={handleFlowerClick(flower.id)}
            frustumCulled={false}
          />
        );
      })}

      {/* Selected Flower Magical Glow Overlay */}
      {selectedFlower && highlightTransform && (
        <group>
          <mesh
            geometry={geometries[selectedFlower.id]}
            position={highlightTransform.position}
            quaternion={highlightTransform.quaternion}
            scale={highlightTransform.scale}
            raycast={() => null}
          >
            <meshStandardMaterial
              vertexColors
              emissive={selectedFlower.color}
              emissiveIntensity={1.65}
              roughness={0.3}
              transparent
              opacity={0.95}
              toneMapped={false}
            />
          </mesh>

          <group position={highlightTransform.bloomPos}>
            <pointLight
              color={selectedFlower.color}
              intensity={1.4}
              distance={1.6}
              decay={2}
            />
            <mesh ref={auraRef} raycast={() => null}>
              <sphereGeometry args={[0.09, 16, 16]} />
              <meshBasicMaterial
                color={selectedFlower.color}
                transparent
                opacity={0.28}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>

            {selectedFlower.isFriendSpecial && (
              <group ref={sparklesRef}>
                {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => {
                  const angle = (idx / 8) * Math.PI * 2;
                  const r = 0.14 + (idx % 2) * 0.05;
                  const y = ((idx % 3) - 1) * 0.06;
                  return (
                    <mesh
                      key={idx}
                      position={[Math.cos(angle) * r, y, Math.sin(angle) * r]}
                      raycast={() => null}
                    >
                      <octahedronGeometry args={[0.012, 0]} />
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
        </group>
      )}
    </group>
  );
}
