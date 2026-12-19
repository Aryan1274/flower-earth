import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import gsap from 'gsap';
import * as THREE from 'three';
import {
  BUTTERFLY_POV_ALTITUDE,
  CAMERA_STATES,
  EARTH_RADIUS,
  GROUND_EYE_HEIGHT,
  GROUND_LAND_THRESHOLD,
  GROUND_WALK_SPEED,
  ORBIT_CAMERA_POS,
  ORBIT_DEFAULT_RADIUS,
  ORBIT_MAX_DISTANCE,
  ORBIT_MIN_DISTANCE,
  SPACE_CAMERA_POS,
} from '../utils/constants';
import { getSurfaceRadius } from '../utils/earthTexture';
import { BOUQUET_CAMERA_POS, BOUQUET_CAMERA_TARGET } from './SpaceBouquet';

export default function CameraRig({
  cameraState,
  isTransitioning,
  joystickRef,
  povStateRef,
  flyTarget,
  onTriggerGroundWalk,
  onTransitionComplete,
}) {
  const { camera, gl } = useThree();
  const controlsRef = useRef(null);
  const prevStateRef = useRef(cameraState);
  const lastFlyKeyRef = useRef(null);

  // Spherical surface walking state (no gimbal lock at poles)
  const playerNormalRef = useRef(new THREE.Vector3(0, 0, 1));
  const playerForwardRef = useRef(new THREE.Vector3(0, 1, 0));
  const pitchRef = useRef(0.05);
  const butterflyPitchRef = useRef(-0.14);

  // Input state refs for 60 FPS loop
  const keysRef = useRef({});
  const dragRef = useRef({ active: false, pointerId: null, lastX: 0, lastY: 0 });

  // Scratch vectors to avoid per-frame allocations
  const scratch = useRef({
    right: new THREE.Vector3(),
    moveDir: new THREE.Vector3(),
    rotAxis: new THREE.Vector3(),
    quat: new THREE.Quaternion(),
    lookDir: new THREE.Vector3(),
    lookTarget: new THREE.Vector3(),
  });

  useEffect(() => {
    camera.position.set(...SPACE_CAMERA_POS);
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);
  }, [camera]);

  // Keyboard listeners for WASD / Arrow keys
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target && e.target.tagName === 'INPUT') return;
      keysRef.current[e.code] = true;
    };
    const onKeyUp = (e) => {
      keysRef.current[e.code] = false;
    };
    const onBlur = () => {
      keysRef.current = {};
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // Pointer drag-to-look in GROUND_WALK and BUTTERFLY_FLY modes (desktop mouse + mobile touch)
  useEffect(() => {
    const dom = gl.domElement;
    if (!dom) return;

    const onPointerDown = (e) => {
      const canLook =
        cameraState === CAMERA_STATES.GROUND_WALK ||
        cameraState === CAMERA_STATES.BUTTERFLY_FLY;
      if (!canLook || isTransitioning) return;
      dragRef.current = {
        active: true,
        pointerId: e.pointerId,
        lastX: e.clientX,
        lastY: e.clientY,
      };
    };

    const onPointerMove = (e) => {
      const canLook =
        cameraState === CAMERA_STATES.GROUND_WALK ||
        cameraState === CAMERA_STATES.BUTTERFLY_FLY;
      if (
        !canLook ||
        isTransitioning ||
        !dragRef.current.active ||
        dragRef.current.pointerId !== e.pointerId
      ) {
        return;
      }

      const dx = e.clientX - dragRef.current.lastX;
      const dy = e.clientY - dragRef.current.lastY;
      dragRef.current.lastX = e.clientX;
      dragRef.current.lastY = e.clientY;

      const sensitivity = e.pointerType === 'touch' ? 0.0045 : 0.0032;

      if (cameraState === CAMERA_STATES.BUTTERFLY_FLY) {
        const pov = povStateRef?.current;
        if (!pov) return;
        scratch.current.quat.setFromAxisAngle(pov.normal, -dx * sensitivity);
        pov.forward.applyQuaternion(scratch.current.quat);
        pov.forward
          .addScaledVector(pov.normal, -pov.forward.dot(pov.normal))
          .normalize();
        butterflyPitchRef.current = THREE.MathUtils.clamp(
          butterflyPitchRef.current - dy * sensitivity,
          -0.65,
          0.45
        );
        return;
      }

      const normal = playerNormalRef.current;
      const forward = playerForwardRef.current;

      // Yaw around local surface normal
      scratch.current.quat.setFromAxisAngle(normal, -dx * sensitivity);
      forward.applyQuaternion(scratch.current.quat);
      forward.addScaledVector(normal, -forward.dot(normal)).normalize();

      // Clamped pitch
      pitchRef.current = THREE.MathUtils.clamp(
        pitchRef.current - dy * sensitivity,
        -1.05,
        1.05
      );
    };

    const onPointerUp = (e) => {
      if (dragRef.current.pointerId === e.pointerId) {
        dragRef.current.active = false;
        dragRef.current.pointerId = null;
      }
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [gl, cameraState, isTransitioning]);

  // Search fly-to-flower GSAP transition (works from any camera state)
  useEffect(() => {
    if (!flyTarget || flyTarget.key === lastFlyKeyRef.current) return;
    lastFlyKeyRef.current = flyTarget.key;

    const startPos = camera.position.clone();
    const startUp = camera.up.clone().normalize();
    const camDir = new THREE.Vector3();
    camera.getWorldDirection(camDir);
    const startTarget = startPos.clone().add(camDir.multiplyScalar(2));

    const flowerNormal = flyTarget.normal.clone().normalize();
    const flowerPos = flyTarget.flowerPos.clone();

    const upRef =
      Math.abs(flowerNormal.y) < 0.9
        ? new THREE.Vector3(0, 1, 0)
        : new THREE.Vector3(1, 0, 0);
    const tangentBack = new THREE.Vector3()
      .crossVectors(upRef, flowerNormal)
      .normalize();

    const endNormal = flowerNormal
      .clone()
      .addScaledVector(tangentBack, 0.055)
      .normalize();
    const endSurfaceR = getSurfaceRadius(endNormal.x, endNormal.y, endNormal.z);
    const endPos = endNormal
      .clone()
      .multiplyScalar(endSurfaceR + GROUND_EYE_HEIGHT);

    const endForward = flowerPos.clone().sub(endPos);
    endForward
      .addScaledVector(endNormal, -endForward.dot(endNormal))
      .normalize();

    const endTarget = flowerPos.clone().addScaledVector(flowerNormal, 0.25);

    const anim = { t: 0 };
    const curPos = new THREE.Vector3();
    const curUp = new THREE.Vector3();
    const curTarget = new THREE.Vector3();

    const tween = gsap.to(anim, {
      t: 1,
      duration: 1.8,
      ease: 'power3.inOut',
      onUpdate: () => {
        const t = anim.t;
        curPos.lerpVectors(startPos, endPos, t);
        curUp.copy(startUp).lerp(endNormal, t).normalize();
        curTarget.lerpVectors(startTarget, endTarget, t);

        camera.position.copy(curPos);
        camera.up.copy(curUp);
        camera.lookAt(curTarget);
      },
      onComplete: () => {
        playerNormalRef.current.copy(endNormal);
        playerForwardRef.current.copy(endForward);
        pitchRef.current = -0.06;
        prevStateRef.current = CAMERA_STATES.GROUND_WALK;
        onTransitionComplete?.();
      },
    });

    return () => tween.kill();
  }, [flyTarget, camera, onTransitionComplete]);

  // Camera state transitions with GSAP
  useEffect(() => {
    const prevState = prevStateRef.current;
    prevStateRef.current = cameraState;

    // 1. SPACE -> ORBIT
    if (prevState === CAMERA_STATES.SPACE && cameraState === CAMERA_STATES.ORBIT) {
      const tween = gsap.to(camera.position, {
        x: ORBIT_CAMERA_POS[0],
        y: ORBIT_CAMERA_POS[1],
        z: ORBIT_CAMERA_POS[2],
        duration: 2.0,
        ease: 'power3.inOut',
        onUpdate: () => {
          camera.up.set(0, 1, 0);
          camera.lookAt(0, 0, 0);
          if (controlsRef.current) {
            controlsRef.current.target.set(0, 0, 0);
            controlsRef.current.update();
          }
        },
        onComplete: () => {
          butterflyPitchRef.current = -0.14;
          onTransitionComplete?.();
        },
      });
      return () => tween.kill();
    }

    // 2. ORBIT -> GROUND_WALK (smooth landing onto spherical surface)
    if (prevState === CAMERA_STATES.ORBIT && cameraState === CAMERA_STATES.GROUND_WALK) {
      const startPos = camera.position.clone();
      const startUp = camera.up.clone().normalize();
      const startTarget = new THREE.Vector3(0, 0, 0);

      const landingNormal = startPos.clone().normalize();
      const landSurfaceR = getSurfaceRadius(landingNormal.x, landingNormal.y, landingNormal.z);
      const endPos = landingNormal.clone().multiplyScalar(landSurfaceR + GROUND_EYE_HEIGHT);

      // Derive tangent forward from camera's current view direction or world up
      const camForward = new THREE.Vector3();
      camera.getWorldDirection(camForward);
      const tangentForward = camForward
        .clone()
        .addScaledVector(landingNormal, -camForward.dot(landingNormal));

      if (tangentForward.lengthSq() < 0.001) {
        const fallback = Math.abs(landingNormal.y) < 0.9
          ? new THREE.Vector3(0, 1, 0)
          : new THREE.Vector3(0, 0, -1);
        tangentForward
          .copy(fallback)
          .addScaledVector(landingNormal, -fallback.dot(landingNormal));
      }
      tangentForward.normalize();

      const endTarget = endPos.clone().add(tangentForward);
      const anim = { t: 0 };
      const curPos = new THREE.Vector3();
      const curUp = new THREE.Vector3();
      const curTarget = new THREE.Vector3();

      const tween = gsap.to(anim, {
        t: 1,
        duration: 1.35,
        ease: 'power3.inOut',
        onUpdate: () => {
          const t = anim.t;
          curPos.lerpVectors(startPos, endPos, t);
          curUp.copy(startUp).lerp(landingNormal, t).normalize();
          curTarget.lerpVectors(startTarget, endTarget, t);

          camera.position.copy(curPos);
          camera.up.copy(curUp);
          camera.lookAt(curTarget);
        },
        onComplete: () => {
          playerNormalRef.current.copy(landingNormal);
          playerForwardRef.current.copy(tangentForward);
          pitchRef.current = 0.04;
          onTransitionComplete?.();
        },
      });
      return () => tween.kill();
    }

    // 3. GROUND_WALK -> ORBIT (Back to Orbit zoom out)
    if (prevState === CAMERA_STATES.GROUND_WALK && cameraState === CAMERA_STATES.ORBIT) {
      const startPos = camera.position.clone();
      const startUp = camera.up.clone().normalize();
      const camDir = new THREE.Vector3();
      camera.getWorldDirection(camDir);
      const startTarget = startPos.clone().add(camDir);

      const normal = playerNormalRef.current.clone().normalize();
      const endPos = normal.multiplyScalar(ORBIT_DEFAULT_RADIUS);
      const endUp = new THREE.Vector3(0, 1, 0);
      const endTarget = new THREE.Vector3(0, 0, 0);

      // Avoid degenerate up vector near exact poles when returning to Orbit
      if (Math.abs(endPos.clone().normalize().y) > 0.98) {
        endPos.z += 1.2;
        endPos.normalize().multiplyScalar(ORBIT_DEFAULT_RADIUS);
      }

      const anim = { t: 0 };
      const curPos = new THREE.Vector3();
      const curUp = new THREE.Vector3();
      const curTarget = new THREE.Vector3();

      const tween = gsap.to(anim, {
        t: 1,
        duration: 1.45,
        ease: 'power3.inOut',
        onUpdate: () => {
          const t = anim.t;
          curPos.lerpVectors(startPos, endPos, t);
          curUp.copy(startUp).lerp(endUp, t).normalize();
          curTarget.lerpVectors(startTarget, endTarget, t);

          camera.position.copy(curPos);
          camera.up.copy(curUp);
          camera.lookAt(curTarget);
        },
        onComplete: () => {
          camera.up.set(0, 1, 0);
          camera.lookAt(0, 0, 0);
          if (controlsRef.current) {
            controlsRef.current.target.set(0, 0, 0);
            controlsRef.current.update();
          }
          onTransitionComplete?.();
        },
      });
      return () => tween.kill();
    }

    // 4. GROUND_WALK -> BUTTERFLY_FLY (attach to flying butterfly)
    if (
      prevState === CAMERA_STATES.GROUND_WALK &&
      cameraState === CAMERA_STATES.BUTTERFLY_FLY
    ) {
      const startPos = camera.position.clone();
      const startUp = camera.up.clone().normalize();
      const camDir = new THREE.Vector3();
      camera.getWorldDirection(camDir);
      const startTarget = startPos.clone().add(camDir);

      const anim = { t: 0 };
      const curPos = new THREE.Vector3();
      const curUp = new THREE.Vector3();
      const curTarget = new THREE.Vector3();
      const targetPos = new THREE.Vector3();
      const targetLook = new THREE.Vector3();

      const tween = gsap.to(anim, {
        t: 1,
        duration: 1.25,
        ease: 'power3.inOut',
        onUpdate: () => {
          const pov = povStateRef?.current;
          if (!pov) return;
          const t = anim.t;
          targetPos.copy(pov.position).addScaledVector(pov.normal, 0.07);
          targetLook
            .copy(targetPos)
            .add(pov.forward)
            .addScaledVector(pov.normal, -0.14);

          curPos.lerpVectors(startPos, targetPos, t);
          curUp.copy(startUp).lerp(pov.normal, t).normalize();
          curTarget.lerpVectors(startTarget, targetLook, t);

          camera.position.copy(curPos);
          camera.up.copy(curUp);
          camera.lookAt(curTarget);
        },
        onComplete: () => {
          butterflyPitchRef.current = -0.14;
          onTransitionComplete?.();
        },
      });
      return () => tween.kill();
    }

    // 5. BUTTERFLY_FLY -> GROUND_WALK (return to ground beneath butterfly)
    if (
      prevState === CAMERA_STATES.BUTTERFLY_FLY &&
      cameraState === CAMERA_STATES.GROUND_WALK
    ) {
      const startPos = camera.position.clone();
      const startUp = camera.up.clone().normalize();
      const camDir = new THREE.Vector3();
      camera.getWorldDirection(camDir);
      const startTarget = startPos.clone().add(camDir);

      const pov = povStateRef?.current;
      const landNormal = pov ? pov.normal.clone().normalize() : startPos.clone().normalize();
      const landForward = pov
        ? pov.forward.clone().addScaledVector(landNormal, -pov.forward.dot(landNormal)).normalize()
        : playerForwardRef.current.clone();

      const landSurfaceR = getSurfaceRadius(landNormal.x, landNormal.y, landNormal.z);
      const endPos = landNormal.clone().multiplyScalar(landSurfaceR + GROUND_EYE_HEIGHT);
      const endTarget = endPos.clone().add(landForward);

      const anim = { t: 0 };
      const curPos = new THREE.Vector3();
      const curUp = new THREE.Vector3();
      const curTarget = new THREE.Vector3();

      const tween = gsap.to(anim, {
        t: 1,
        duration: 1.15,
        ease: 'power3.inOut',
        onUpdate: () => {
          const t = anim.t;
          curPos.lerpVectors(startPos, endPos, t);
          curUp.copy(startUp).lerp(landNormal, t).normalize();
          curTarget.lerpVectors(startTarget, endTarget, t);

          camera.position.copy(curPos);
          camera.up.copy(curUp);
          camera.lookAt(curTarget);
        },
        onComplete: () => {
          playerNormalRef.current.copy(landNormal);
          playerForwardRef.current.copy(landForward);
          pitchRef.current = 0.04;
          onTransitionComplete?.();
        },
      });
      return () => tween.kill();
    }

    // 6. ANY STATE -> SPACE_BOUQUET (Left: Earth, Right: GitHub Repo Flowers + Message)
    if (cameraState === CAMERA_STATES.SPACE_BOUQUET) {
      const startPos = camera.position.clone();
      const startUp = camera.up.clone().normalize();
      const camDir = new THREE.Vector3();
      camera.getWorldDirection(camDir);
      const startTarget = startPos.clone().add(camDir.multiplyScalar(6));

      const endPos = BOUQUET_CAMERA_POS.clone();
      const endUp = new THREE.Vector3(0, 1, 0);
      const endTarget = BOUQUET_CAMERA_TARGET.clone();

      const anim = { t: 0 };
      const curPos = new THREE.Vector3();
      const curUp = new THREE.Vector3();
      const curTarget = new THREE.Vector3();

      const tween = gsap.to(anim, {
        t: 1,
        duration: 1.65,
        ease: 'power3.inOut',
        onUpdate: () => {
          const t = anim.t;
          curPos.lerpVectors(startPos, endPos, t);
          curUp.copy(startUp).lerp(endUp, t).normalize();
          curTarget.lerpVectors(startTarget, endTarget, t);

          camera.position.copy(curPos);
          camera.up.copy(curUp);
          camera.lookAt(curTarget);
        },
        onComplete: () => {
          camera.up.set(0, 1, 0);
          camera.lookAt(BOUQUET_CAMERA_TARGET);
          onTransitionComplete?.();
        },
      });
      return () => tween.kill();
    }

    // 7. SPACE_BOUQUET -> ORBIT (return to Earth orbit)
    if (
      prevState === CAMERA_STATES.SPACE_BOUQUET &&
      cameraState === CAMERA_STATES.ORBIT
    ) {
      const startPos = camera.position.clone();
      const startTarget = BOUQUET_CAMERA_TARGET.clone();
      const endPos = new THREE.Vector3(...ORBIT_CAMERA_POS);
      const endTarget = new THREE.Vector3(0, 0, 0);

      const anim = { t: 0 };
      const curPos = new THREE.Vector3();
      const curTarget = new THREE.Vector3();

      const tween = gsap.to(anim, {
        t: 1,
        duration: 1.5,
        ease: 'power3.inOut',
        onUpdate: () => {
          const t = anim.t;
          curPos.lerpVectors(startPos, endPos, t);
          curTarget.lerpVectors(startTarget, endTarget, t);
          camera.position.copy(curPos);
          camera.up.set(0, 1, 0);
          camera.lookAt(curTarget);
        },
        onComplete: () => {
          camera.up.set(0, 1, 0);
          camera.lookAt(0, 0, 0);
          if (controlsRef.current) {
            controlsRef.current.target.set(0, 0, 0);
            controlsRef.current.update();
          }
          onTransitionComplete?.();
        },
      });
      return () => tween.kill();
    }
  }, [cameraState, camera, povStateRef, onTransitionComplete]);

  // Frame loop: detect close zoom in ORBIT, or handle spherical walking / butterfly POV
  useFrame(({ clock }, delta) => {
    if (isTransitioning) return;

    if (cameraState === CAMERA_STATES.BUTTERFLY_FLY) {
      const pov = povStateRef?.current;
      if (!pov) return;

      const keys = keysRef.current;
      let throttleInput = 0;
      let steerInput = 0;

      if (keys.KeyW || keys.ArrowUp) throttleInput += 1;
      if (keys.KeyS || keys.ArrowDown) throttleInput -= 1;
      if (keys.KeyD || keys.ArrowRight) steerInput += 1;
      if (keys.KeyA || keys.ArrowLeft) steerInput -= 1;

      if (joystickRef?.current) {
        steerInput += joystickRef.current.x;
        throttleInput += joystickRef.current.y;
      }

      const dt = Math.min(delta, 0.05);
      const { right, rotAxis, quat, lookDir, lookTarget } = scratch.current;

      // Steer butterfly left/right around local surface normal
      if (Math.abs(steerInput) > 0.01) {
        const turnSpeed = 1.9;
        quat.setFromAxisAngle(pov.normal, -steerInput * turnSpeed * dt);
        pov.forward.applyQuaternion(quat);
        pov.forward
          .addScaledVector(pov.normal, -pov.forward.dot(pov.normal))
          .normalize();
      }

      // Cruise forward continuously above the flower canopy; W/S adjusts speed
      const baseSpeed = 1.25;
      const speed = THREE.MathUtils.clamp(
        baseSpeed + throttleInput * 0.95,
        0.35,
        2.6
      );
      const angle = (speed * dt) / EARTH_RADIUS;

      rotAxis.crossVectors(pov.normal, pov.forward).normalize();
      quat.setFromAxisAngle(rotAxis, angle);

      pov.normal.applyQuaternion(quat).normalize();
      pov.forward.applyQuaternion(quat);
      pov.forward
        .addScaledVector(pov.normal, -pov.forward.dot(pov.normal))
        .normalize();

      const t = clock.getElapsedTime();
      const butterflyAltitude = BUTTERFLY_POV_ALTITUDE + Math.sin(t * 3.2) * 0.055;
      const bSurfaceR = getSurfaceRadius(pov.normal.x, pov.normal.y, pov.normal.z);
      pov.position.copy(pov.normal).multiplyScalar(bSurfaceR + butterflyAltitude);

      const flutterBob = Math.sin(t * 5.2) * 0.02;
      camera.position
        .copy(pov.position)
        .addScaledVector(pov.normal, 0.16 + flutterBob);
      camera.up.copy(pov.normal);

      right.crossVectors(pov.forward, pov.normal).normalize();
      quat.setFromAxisAngle(right, butterflyPitchRef.current);
      lookDir.copy(pov.forward).applyQuaternion(quat);
      lookTarget.copy(camera.position).add(lookDir);
      camera.lookAt(lookTarget);
      return;
    }

    if (cameraState === CAMERA_STATES.ORBIT) {
      if (camera.position.length() <= GROUND_LAND_THRESHOLD) {
        onTriggerGroundWalk?.();
      }
      return;
    }

    if (cameraState === CAMERA_STATES.GROUND_WALK) {
      const keys = keysRef.current;
      let forwardInput = 0;
      let strafeInput = 0;

      if (keys.KeyW || keys.ArrowUp) forwardInput += 1;
      if (keys.KeyS || keys.ArrowDown) forwardInput -= 1;
      if (keys.KeyD || keys.ArrowRight) strafeInput += 1;
      if (keys.KeyA || keys.ArrowLeft) strafeInput -= 1;

      if (joystickRef?.current) {
        strafeInput += joystickRef.current.x;
        forwardInput += joystickRef.current.y;
      }

      const normal = playerNormalRef.current;
      const forward = playerForwardRef.current;
      const { right, moveDir, rotAxis, quat, lookDir, lookTarget } = scratch.current;

      right.crossVectors(forward, normal).normalize();

      if (Math.abs(forwardInput) > 0.01 || Math.abs(strafeInput) > 0.01) {
        moveDir
          .set(0, 0, 0)
          .addScaledVector(forward, forwardInput)
          .addScaledVector(right, strafeInput);

        const mag = Math.min(1, moveDir.length());
        if (mag > 0.01) {
          moveDir.normalize();
          const dt = Math.min(delta, 0.05);
          const angle = (GROUND_WALK_SPEED * mag * dt) / EARTH_RADIUS;

          rotAxis.crossVectors(normal, moveDir).normalize();
          quat.setFromAxisAngle(rotAxis, angle);

          normal.applyQuaternion(quat).normalize();
          forward.applyQuaternion(quat);
          forward.addScaledVector(normal, -forward.dot(normal)).normalize();
          right.crossVectors(forward, normal).normalize();
        }
      }

      const gSurfaceR = getSurfaceRadius(normal.x, normal.y, normal.z);
      camera.position.copy(normal).multiplyScalar(gSurfaceR + GROUND_EYE_HEIGHT);
      camera.up.copy(normal);

      quat.setFromAxisAngle(right, pitchRef.current);
      lookDir.copy(forward).applyQuaternion(quat);
      lookTarget.copy(camera.position).add(lookDir);
      camera.lookAt(lookTarget);
    }
  });

  const orbitEnabled = cameraState === CAMERA_STATES.ORBIT && !isTransitioning;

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
