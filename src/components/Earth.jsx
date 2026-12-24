import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CAMERA_STATES, EARTH_RADIUS } from '../utils/constants';
import { QUALITY } from '../utils/deviceTier';
import { createStylizedEarthTexture, getSurfaceRadius } from '../utils/earthTexture';
import FlowerField from './FlowerField';
import GrassField from './GrassField';
import GardenSprites from './GardenSprites';

export default function Earth({
  cameraState,
  flowerData,
  selectedFlower,
  onEarthClick,
  onSelectFlower,
  onClearSelection,
}) {
  const earthGroupRef = useRef(null);
  const [hovered, setHovered] = useState(false);

  const earthTexture = useMemo(
    () => createStylizedEarthTexture(QUALITY.earthTexWidth, QUALITY.earthTexHeight),
    []
  );

  const earthGeometry = useMemo(() => {
    const geo = new THREE.SphereGeometry(
      EARTH_RADIUS,
      QUALITY.earthSegments,
      QUALITY.earthSegments
    );
    const pos = geo.getAttribute('position');
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).normalize();
      const r = getSurfaceRadius(v.x, v.y, v.z);
      pos.setXYZ(i, v.x * r, v.y * r, v.z * r);
    }
    geo.computeVertexNormals();
    return geo;
  }, []);

  const atmosphereUniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color('#56c8ff') },
      uIntensity: { value: 0.95 },
    }),
    []
  );

  useFrame((_, delta) => {
    if (!earthGroupRef.current) return;
    // Rotate Earth gently in SPACE mode; align to 0 when flying/landing
    if (cameraState === CAMERA_STATES.SPACE) {
      earthGroupRef.current.rotation.y += delta * 0.14;
    } else if (Math.abs(earthGroupRef.current.rotation.y) > 0.001) {
      // Normalize to [-PI, PI] and smoothly settle to 0 so world coords match flower buckets
      const twoPi = Math.PI * 2;
      let r = earthGroupRef.current.rotation.y % twoPi;
      if (r > Math.PI) r -= twoPi;
      if (r < -Math.PI) r += twoPi;
      earthGroupRef.current.rotation.y = THREE.MathUtils.lerp(r, 0, Math.min(1, delta * 4));
    }
  });

  const handlePointerOver = (e) => {
    if (cameraState === CAMERA_STATES.SPACE) {
      e.stopPropagation();
      setHovered(true);
      document.body.style.cursor = 'pointer';
    }
  };

  const handlePointerOut = () => {
    if (hovered) {
      setHovered(false);
      document.body.style.cursor = 'auto';
    }
  };

  const handleClick = (e) => {
    if (cameraState === CAMERA_STATES.SPACE) {
      e.stopPropagation();
      setHovered(false);
      document.body.style.cursor = 'auto';
      onEarthClick?.();
      return;
    }

    if (
      (cameraState === CAMERA_STATES.ORBIT ||
        cameraState === CAMERA_STATES.GROUND_WALK) &&
      e.delta <= 6
    ) {
      onClearSelection?.();
    }
  };

  const showAtmosphere =
    cameraState === CAMERA_STATES.SPACE ||
    cameraState === CAMERA_STATES.ORBIT ||
    cameraState === CAMERA_STATES.SPACE_BOUQUET;

  return (
    <group ref={earthGroupRef}>
      {/* Stylized Earth Sphere with gentle rolling hills */}
      <mesh
        geometry={earthGeometry}
        onClick={handleClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      >
        <meshStandardMaterial
          map={earthTexture}
          roughness={0.78}
          metalness={0.05}
        />
      </mesh>

      {/* Live swaying grass blades across the entire meadow globe */}
      <GrassField />

      {/* Real photographic poppies, cosmos & botanical foliage from garden/atlas.webp */}
      <GardenSprites />

      {/* Procedural 3D Mixed Flowers scattered across the globe */}
      <FlowerField
        cameraState={cameraState}
        flowerData={flowerData}
        selectedFlower={selectedFlower}
        onSelectFlower={onSelectFlower}
      />

      {/* Soft Inner Rim Atmosphere (Space/Orbit only, hidden when landed) */}
      {showAtmosphere && (
        <mesh scale={1.03} raycast={() => null}>
          <sphereGeometry
            args={[EARTH_RADIUS, QUALITY.atmosphereSegments, QUALITY.atmosphereSegments]}
          />
          <shaderMaterial
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            uniforms={atmosphereUniforms}
            vertexShader={`
              varying vec3 vNormal;
              varying vec3 vViewDir;

              void main() {
                vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                vNormal = normalize(normalMatrix * normal);
                vViewDir = normalize(-mvPosition.xyz);
                gl_Position = projectionMatrix * mvPosition;
              }
            `}
            fragmentShader={`
              uniform vec3 uColor;
              varying vec3 vNormal;
              varying vec3 vViewDir;

              void main() {
                float fresnel = pow(1.0 - max(0.0, dot(vNormal, vViewDir)), 3.2);
                gl_FragColor = vec4(uColor, fresnel * 0.45);
              }
            `}
          />
        </mesh>
      )}

      {/* Outer Glowing Atmosphere Halo (Space/Orbit only, hidden when landed) */}
      {showAtmosphere && (
        <mesh scale={1.16} raycast={() => null}>
          <sphereGeometry
            args={[EARTH_RADIUS, QUALITY.atmosphereSegments, QUALITY.atmosphereSegments]}
          />
          <shaderMaterial
            side={THREE.BackSide}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            uniforms={atmosphereUniforms}
            vertexShader={`
              varying vec3 vNormal;
              varying vec3 vViewDir;

              void main() {
                vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                vNormal = normalize(normalMatrix * normal);
                vViewDir = normalize(-mvPosition.xyz);
                gl_Position = projectionMatrix * mvPosition;
              }
            `}
            fragmentShader={`
              uniform vec3 uColor;
              uniform float uIntensity;
              varying vec3 vNormal;
              varying vec3 vViewDir;

              void main() {
                float glow = pow(max(0.0, 0.72 - dot(vNormal, vViewDir)), 2.8) * uIntensity;
                gl_FragColor = vec4(uColor, glow * 0.75);
              }
            `}
          />
        </mesh>
      )}
    </group>
  );
}
