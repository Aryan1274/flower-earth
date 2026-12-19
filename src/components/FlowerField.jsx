import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ARCHETYPE_IDS, FLOWERS_BY_ID } from '../data/flowersData';
import { CAMERA_STATES } from '../utils/constants';
import { generateAllFlowerGeometries } from '../utils/flowerGenerator';
import { generateMixedFlowerInstances } from '../utils/flowerInstances';

export default function FlowerField({
  cameraState,
  flowerData,
  selectedFlower,
  onSelectFlower,
}) {
  const timeUniform = useMemo(() => ({ value: 0 }), []);
  const geometries = useMemo(() => generateAllFlowerGeometries(), []);
  const fallbackData = useMemo(
    () => (flowerData ? null : generateMixedFlowerInstances()),
    [flowerData]
  );
  const { archetypeBuckets } = flowerData || fallbackData;

  const meshRefs = useRef({});
  const auraRef = useRef(null);
  const sparklesRef = useRef(null);

  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.52,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = timeUniform;
      shader.vertexShader =
        `uniform float uTime;\n` +
        `attribute float aPetalMask;\n` +
        `attribute vec3 aPetalColor;\n` +
        `varying float vPetalMask;\n` +
        `varying vec3 vPetalColor;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          vPetalMask = aPetalMask;
          vPetalColor = aPetalColor;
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

      shader.fragmentShader =
        `varying float vPetalMask;\n` +
        `varying vec3 vPetalColor;\n` +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `
            #include <color_fragment>
            diffuseColor.rgb *= mix(vec3(1.0), vPetalColor, vPetalMask);
            `
          )
          .replace(
            '#include <emissivemap_fragment>',
            `
            #include <emissivemap_fragment>
            totalEmissiveRadiance += vPetalColor * vPetalMask * 0.14;
            `
          );
    };
    mat.customProgramCacheKey = () => 'flower-botanical-100-v1';
    return mat;
  }, [timeUniform]);

  // Attach per-instance matrix & aPetalColor attribute to each archetype InstancedMesh
  useEffect(() => {
    ARCHETYPE_IDS.forEach((archetype) => {
      const mesh = meshRefs.current[archetype];
      const geo = geometries[archetype];
      const items = archetypeBuckets[archetype];
      if (!mesh || !geo || !items || items.length === 0) return;

      const petalColors = new Float32Array(items.length * 3);
      for (let i = 0; i < items.length; i++) {
        mesh.setMatrixAt(i, items[i].matrix);
        petalColors[i * 3] = items[i].color.r;
        petalColors[i * 3 + 1] = items[i].color.g;
        petalColors[i * 3 + 2] = items[i].color.b;
      }

      geo.setAttribute(
        'aPetalColor',
        new THREE.InstancedBufferAttribute(petalColors, 3)
      );
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    });
  }, [archetypeBuckets, geometries]);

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

  const handleFlowerClick = (archetype) => (e) => {
    if (!canSelect) return;
    if (e.delta > 6) return;
    if (e.instanceId === undefined) return;
    e.stopPropagation();

    const item = archetypeBuckets[archetype]?.[e.instanceId];
    if (!item) return;

    const meta = FLOWERS_BY_ID[item.flowerId];
    if (!meta) return;

    onSelectFlower?.({
      ...meta,
      archetype,
      instanceId: e.instanceId,
    });
  };

  // Compute transform for the selected flower's magical glow overlay
  const highlightTransform = useMemo(() => {
    if (
      !selectedFlower ||
      !selectedFlower.archetype ||
      selectedFlower.instanceId === undefined
    ) {
      return null;
    }
    const item =
      archetypeBuckets[selectedFlower.archetype]?.[selectedFlower.instanceId];
    if (!item) return null;

    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    item.matrix.decompose(pos, quat, scale);

    const normal = pos.clone().normalize();
    const bloomPos = pos.clone().addScaledVector(normal, 0.14);

    return {
      position: [pos.x, pos.y, pos.z],
      quaternion: [quat.x, quat.y, quat.z, quat.w],
      scale: [scale.x * 1.2, scale.y * 1.2, scale.z * 1.2],
      bloomPos: [bloomPos.x, bloomPos.y, bloomPos.z],
    };
  }, [selectedFlower, archetypeBuckets]);

  return (
    <group>
      {ARCHETYPE_IDS.map((archetype) => {
        const count = archetypeBuckets[archetype]?.length || 0;
        if (count === 0) return null;
        return (
          <instancedMesh
            key={archetype}
            ref={(el) => {
              meshRefs.current[archetype] = el;
            }}
            args={[geometries[archetype], material, count]}
            onClick={handleFlowerClick(archetype)}
            frustumCulled={false}
          />
        );
      })}

      {/* Selected Flower Magical Glow Overlay */}
      {selectedFlower && highlightTransform && (
        <group>
          <mesh
            geometry={geometries[selectedFlower.archetype]}
            position={highlightTransform.position}
            quaternion={highlightTransform.quaternion}
            scale={highlightTransform.scale}
            raycast={() => null}
          >
            <meshStandardMaterial
              color={selectedFlower.color}
              emissive={selectedFlower.color}
              emissiveIntensity={1.65}
              roughness={0.3}
              transparent
              opacity={0.95}
              toneMapped={false}
              side={THREE.DoubleSide}
            />
          </mesh>

          <group position={highlightTransform.bloomPos}>
            <pointLight
              color={selectedFlower.color}
              intensity={1.5}
              distance={1.8}
              decay={2}
            />
            <mesh ref={auraRef} raycast={() => null}>
              <sphereGeometry args={[0.095, 16, 16]} />
              <meshBasicMaterial
                color={selectedFlower.color}
                transparent
                opacity={0.3}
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
