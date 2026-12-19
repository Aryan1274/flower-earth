import { useRef } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { CAMERA_STATES, SPACE_CAMERA_POS } from '../utils/constants';
import Starfield from './Starfield';
import Earth from './Earth';
import Butterflies from './Butterflies';
import SpaceBouquet from './SpaceBouquet';
import CameraRig from './CameraRig';

export default function SpaceScene({
  cameraState,
  isTransitioning,
  joystickRef,
  flowerData,
  selectedFlower,
  gatherTarget,
  flyTarget,
  bouquetKey,
  onEarthClick,
  onSelectFlower,
  onClearSelection,
  onTriggerGroundWalk,
  onTransitionComplete,
}) {
  const povStateRef = useRef({
    normal: new THREE.Vector3(0, 1, 0),
    forward: new THREE.Vector3(0, 0, 1),
    position: new THREE.Vector3(0, 5.4, 0),
  });

  return (
    <Canvas
      dpr={[1, 2]}
      camera={{
        position: SPACE_CAMERA_POS,
        fov: 50,
        near: 0.1,
        far: 400,
      }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onPointerMissed={() => onClearSelection?.()}
    >
      <color attach="background" args={['#03050c']} />

      {/* Balanced space & sun lighting */}
      <ambientLight intensity={0.45} color="#b8d4ff" />
      <hemisphereLight args={['#a9d6ff', '#162447', 0.55]} />
      <directionalLight position={[18, 12, 16]} intensity={2.1} color="#fff7e8" />
      <directionalLight position={[-14, -8, -12]} intensity={0.35} color="#4ea8de" />

      <Starfield />
      <Earth
        cameraState={cameraState}
        flowerData={flowerData}
        selectedFlower={selectedFlower}
        onEarthClick={onEarthClick}
        onSelectFlower={onSelectFlower}
        onClearSelection={onClearSelection}
      />
      <Butterflies
        povStateRef={povStateRef}
        gatherTarget={gatherTarget}
        isButterflyPOV={cameraState === CAMERA_STATES.BUTTERFLY_FLY}
        isTransitioning={isTransitioning}
      />
      <SpaceBouquet
        active={cameraState === CAMERA_STATES.SPACE_BOUQUET}
        bouquetKey={bouquetKey}
      />
      <CameraRig
        cameraState={cameraState}
        isTransitioning={isTransitioning}
        joystickRef={joystickRef}
        povStateRef={povStateRef}
        flyTarget={flyTarget}
        onTriggerGroundWalk={onTriggerGroundWalk}
        onTransitionComplete={onTransitionComplete}
      />
    </Canvas>
  );
}
