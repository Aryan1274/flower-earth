import { Canvas } from '@react-three/fiber';
import { SPACE_CAMERA_POS } from '../utils/constants';
import Starfield from './Starfield';
import Earth from './Earth';
import CameraRig from './CameraRig';

export default function SpaceScene({
  cameraState,
  isTransitioning,
  joystickRef,
  onEarthClick,
  onTriggerGroundWalk,
  onTransitionComplete,
}) {
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{
        position: SPACE_CAMERA_POS,
        fov: 45,
        near: 0.1,
        far: 300,
      }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
    >
      <color attach="background" args={['#03050c']} />

      {/* Balanced space & sun lighting */}
      <ambientLight intensity={0.45} color="#b8d4ff" />
      <hemisphereLight args={['#a9d6ff', '#162447', 0.55]} />
      <directionalLight position={[18, 12, 16]} intensity={2.1} color="#fff7e8" />
      <directionalLight position={[-14, -8, -12]} intensity={0.35} color="#4ea8de" />

      <Starfield />
      <Earth cameraState={cameraState} onEarthClick={onEarthClick} />
      <CameraRig
        cameraState={cameraState}
        isTransitioning={isTransitioning}
        joystickRef={joystickRef}
        onTriggerGroundWalk={onTriggerGroundWalk}
        onTransitionComplete={onTransitionComplete}
      />
    </Canvas>
  );
}
