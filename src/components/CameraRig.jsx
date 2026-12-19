import { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import gsap from 'gsap';
import {
  CAMERA_STATES,
  ORBIT_CAMERA_POS,
  ORBIT_MAX_DISTANCE,
  ORBIT_MIN_DISTANCE,
  SPACE_CAMERA_POS,
} from '../utils/constants';

export default function CameraRig({
  cameraState,
  isTransitioning,
  onTransitionComplete,
}) {
  const { camera } = useThree();
  const controlsRef = useRef(null);
  const prevStateRef = useRef(cameraState);

  useEffect(() => {
    // Initial SPACE camera placement
    camera.position.set(...SPACE_CAMERA_POS);
    camera.lookAt(0, 0, 0);
  }, [camera]);

  useEffect(() => {
    const prevState = prevStateRef.current;
    prevStateRef.current = cameraState;

    if (prevState === CAMERA_STATES.SPACE && cameraState === CAMERA_STATES.ORBIT) {
      const tween = gsap.to(camera.position, {
        x: ORBIT_CAMERA_POS[0],
        y: ORBIT_CAMERA_POS[1],
        z: ORBIT_CAMERA_POS[2],
        duration: 2.0,
        ease: 'power3.inOut',
        onUpdate: () => {
          camera.lookAt(0, 0, 0);
          if (controlsRef.current) {
            controlsRef.current.target.set(0, 0, 0);
            controlsRef.current.update();
          }
        },
        onComplete: () => {
          onTransitionComplete?.();
        },
      });

      return () => tween.kill();
    }
  }, [cameraState, camera, onTransitionComplete]);

  const orbitEnabled =
    cameraState === CAMERA_STATES.ORBIT && !isTransitioning;

  return (
    <OrbitControls
      ref={controlsRef}
      enabled={orbitEnabled}
      enablePan={false}
      enableZoom={orbitEnabled}
      enableRotate={orbitEnabled}
      enableDamping
      dampingFactor={0.06}
      rotateSpeed={0.65}
      zoomSpeed={0.8}
      minDistance={ORBIT_MIN_DISTANCE}
      maxDistance={ORBIT_MAX_DISTANCE}
      target={[0, 0, 0]}
    />
  );
}
