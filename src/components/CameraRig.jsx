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
  useFlatWorld,
  joystickRef,
  povStateRef,
  flyTarget,
  onTriggerGroundWalk,
  onTransitionComplete,
  onSetFlatWorld,
  onSetMistOpacity,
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
        const upAxis = new THREE.Vector3(0, 1, 0);
        scratch.current.quat.setFromAxisAngle(upAxis, -dx * sensitivity);
        pov.forward.applyQuaternion(scratch.current.quat);
        pov.forward.y = 0;
        pov.forward.normalize();
        butterflyPitchRef.current = THREE.MathUtils.clamp(
          butterflyPitchRef.current - dy * sensitivity,
          -0.65,
          0.45
        );
        return;
      }

      const forward = playerForwardRef.current;

      // Yaw around world Y axis on flat garden ground
      scratch.current.quat.setFromAxisAngle(
        scratch.current.rotAxis.set(0, 1, 0),
        -dx * sensitivity
      );
      forward.applyQuaternion(scratch.current.quat);
      forward.y = 0;
      forward.normalize();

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

  // Search fly-to-flower GSAP transition
  useEffect(() => {
    if (!flyTarget || flyTarget.key === lastFlyKeyRef.current) return;
    lastFlyKeyRef.current = flyTarget.key;

    // If already in FlatGardenWorld, glide smoothly without returning to round Earth
    if (useFlatWorld) {
      const anim = { mist: 0 };
      let swapped = false;
      const tween = gsap.to(anim, {
        mist: 1,
        duration: 0.75,
        ease: 'sine.inOut',
        onUpdate: () => {
          const veil = Math.sin(anim.mist * Math.PI);
          onSetMistOpacity?.(veil * 0.85);
          if (anim.mist >= 0.5 && !swapped) {
            swapped = true;
            camera.position.set(0, GROUND_EYE_HEIGHT, 0);
            camera.up.set(0, 1, 0);
            playerNormalRef.current.set(0, 1, 0);
            playerForwardRef.current.set(0, 0, -1);
            pitchRef.current = 0.02;
            camera.lookAt(0, GROUND_EYE_HEIGHT, -1);
          }
        },
        onComplete: () => {
          onSetMistOpacity?.(0);
          prevStateRef.current = CAMERA_STATES.GROUND_WALK;
          onTransitionComplete?.();
        },
      });
      return () => tween.kill();
    }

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
    let enteredFlat = false;

    const tween = gsap.to(anim, {
      t: 1,
      duration: 1.65,
      ease: 'power3.inOut',
      onUpdate: () => {
        const t = anim.t;
        // Soft atmospheric mist peak around t=0.72 so Earth -> FlatGarden swap is invisible
        if (t > 0.45 && t < 0.72) {
          onSetMistOpacity?.((t - 0.45) / 0.27);
        } else if (t >= 0.72) {
          if (!enteredFlat) {
            enteredFlat = true;
            onSetFlatWorld?.(true);
            camera.position.set(0, GROUND_EYE_HEIGHT, 0);
            camera.up.set(0, 1, 0);
            playerNormalRef.current.set(0, 1, 0);
            playerForwardRef.current.set(0, 0, -1);
            pitchRef.current = 0.04;
            camera.lookAt(0, GROUND_EYE_HEIGHT, -1);
          }
          onSetMistOpacity?.(Math.max(0, 1 - (t - 0.72) / 0.28));
        }

        if (!enteredFlat) {
          curPos.lerpVectors(startPos, endPos, t);
          curUp.copy(startUp).lerp(endNormal, t).normalize();
          curTarget.lerpVectors(startTarget, endTarget, t);

          camera.position.copy(curPos);
          camera.up.copy(curUp);
          camera.lookAt(curTarget);
        }
      },
      onComplete: () => {
        onSetMistOpacity?.(0);
        onSetFlatWorld?.(true);
        prevStateRef.current = CAMERA_STATES.GROUND_WALK;
        onTransitionComplete?.();
      },
    });

    return () => tween.kill();
  }, [flyTarget, camera, useFlatWorld, onTransitionComplete, onSetFlatWorld, onSetMistOpacity]);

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

    // 2. ORBIT -> GROUND_WALK (smooth atmospheric landing into FlatGardenWorld)
    if (prevState === CAMERA_STATES.ORBIT && cameraState === CAMERA_STATES.GROUND_WALK) {
      const startPos = camera.position.clone();
      const startUp = camera.up.clone().normalize();
      const startTarget = new THREE.Vector3(0, 0, 0);

      const landingNormal = startPos.clone().normalize();
      const landSurfaceR = getSurfaceRadius(landingNormal.x, landingNormal.y, landingNormal.z);
      const endPos = landingNormal.clone().multiplyScalar(landSurfaceR + GROUND_EYE_HEIGHT);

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
      let enteredFlat = false;

      const tween = gsap.to(anim, {
        t: 1,
        duration: 1.45,
        ease: 'power3.inOut',
        onUpdate: () => {
          const t = anim.t;
          if (t > 0.42 && t < 0.7) {
            onSetMistOpacity?.((t - 0.42) / 0.28);
          } else if (t >= 0.7) {
            if (!enteredFlat) {
              enteredFlat = true;
              onSetFlatWorld?.(true);
              playerNormalRef.current.set(0, 1, 0);
              playerForwardRef.current.set(0, 0, -1);
              camera.position.set(0, GROUND_EYE_HEIGHT, 0);
              camera.up.set(0, 1, 0);
              pitchRef.current = 0.04;
              camera.lookAt(0, GROUND_EYE_HEIGHT, -1);
            }
            onSetMistOpacity?.(Math.max(0, 1 - (t - 0.7) / 0.3));
          }

          if (!enteredFlat) {
            curPos.lerpVectors(startPos, endPos, t);
            curUp.copy(startUp).lerp(landingNormal, t).normalize();
            curTarget.lerpVectors(startTarget, endTarget, t);

            camera.position.copy(curPos);
            camera.up.copy(curUp);
            camera.lookAt(curTarget);
          }
        },
        onComplete: () => {
          onSetMistOpacity?.(0);
          onSetFlatWorld?.(true);
          onTransitionComplete?.();
        },
      });
      return () => tween.kill();
    }

    // 3. GROUND_WALK -> ORBIT (Back to Orbit zoom out with atmospheric mist)
    if (prevState === CAMERA_STATES.GROUND_WALK && cameraState === CAMERA_STATES.ORBIT) {
      const startPos = new THREE.Vector3(0, EARTH_RADIUS + GROUND_EYE_HEIGHT, 0.5);
      const startUp = new THREE.Vector3(0, 1, 0);
      const startTarget = new THREE.Vector3(0, EARTH_RADIUS + GROUND_EYE_HEIGHT, -2);

      const endPos = new THREE.Vector3(...ORBIT_CAMERA_POS);
      const endUp = new THREE.Vector3(0, 1, 0);
      const endTarget = new THREE.Vector3(0, 0, 0);

      const anim = { t: 0 };
      const curPos = new THREE.Vector3();
      const curUp = new THREE.Vector3();
      const curTarget = new THREE.Vector3();
      let exitedFlat = false;

      const tween = gsap.to(anim, {
        t: 1,
        duration: 1.45,
        ease: 'power3.inOut',
        onUpdate: () => {
          const t = anim.t;
          if (t < 0.25) {
            onSetMistOpacity?.(t / 0.25);
          } else {
            if (!exitedFlat) {
              exitedFlat = true;
              onSetFlatWorld?.(false);
            }
            if (t < 0.52) {
              onSetMistOpacity?.(Math.max(0, 1 - (t - 0.25) / 0.27));
            } else {
              onSetMistOpacity?.(0);
            }
            const mt = (t - 0.25) / 0.75;
            curPos.lerpVectors(startPos, endPos, mt);
            curUp.copy(startUp).lerp(endUp, mt).normalize();
            curTarget.lerpVectors(startTarget, endTarget, mt);

            camera.position.copy(curPos);
            camera.up.copy(curUp);
            camera.lookAt(curTarget);
          }
        },
        onComplete: () => {
          onSetMistOpacity?.(0);
          onSetFlatWorld?.(false);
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

    // 4. GROUND_WALK -> BUTTERFLY_FLY (smooth lift-off inside FlatGardenWorld)
    if (
      prevState === CAMERA_STATES.GROUND_WALK &&
      cameraState === CAMERA_STATES.BUTTERFLY_FLY
    ) {
      const startPos = camera.position.clone();
      const camDir = new THREE.Vector3();
      camera.getWorldDirection(camDir);
      const startTarget = startPos.clone().add(camDir);

      const pov = povStateRef?.current;
      if (pov) {
        pov.normal.set(0, 1, 0);
        const flatFwd = new THREE.Vector3(camDir.x, 0, camDir.z);
        if (flatFwd.lengthSq() > 0.001) pov.forward.copy(flatFwd.normalize());
        pov.position.set(startPos.x, BUTTERFLY_POV_ALTITUDE, startPos.z);
      }

      const endPos = new THREE.Vector3(startPos.x, BUTTERFLY_POV_ALTITUDE + 0.16, startPos.z);
      const endTarget = endPos
        .clone()
        .add(pov ? pov.forward : new THREE.Vector3(0, 0, -1))
        .add(new THREE.Vector3(0, -0.14, 0));

      const anim = { t: 0 };
      const curPos = new THREE.Vector3();
      const curTarget = new THREE.Vector3();

      const tween = gsap.to(anim, {
        t: 1,
        duration: 0.9,
        ease: 'power2.inOut',
        onUpdate: () => {
          const t = anim.t;
          curPos.lerpVectors(startPos, endPos, t);
          curTarget.lerpVectors(startTarget, endTarget, t);
          camera.position.copy(curPos);
          camera.up.set(0, 1, 0);
          camera.lookAt(curTarget);
        },
        onComplete: () => {
          butterflyPitchRef.current = -0.14;
          onTransitionComplete?.();
        },
      });
      return () => tween.kill();
    }

    // 5. BUTTERFLY_FLY -> GROUND_WALK (return to flat ground beneath butterfly)
    if (
      prevState === CAMERA_STATES.BUTTERFLY_FLY &&
      cameraState === CAMERA_STATES.GROUND_WALK
    ) {
      const startPos = camera.position.clone();
      const startUp = new THREE.Vector3(0, 1, 0);
      const camDir = new THREE.Vector3();
      camera.getWorldDirection(camDir);
      const startTarget = startPos.clone().add(camDir);

      const pov = povStateRef?.current;
      const landNormal = new THREE.Vector3(0, 1, 0);
      const landForward = pov
        ? new THREE.Vector3(pov.forward.x, 0, pov.forward.z).normalize()
        : new THREE.Vector3(0, 0, -1);

      const endPos = new THREE.Vector3(startPos.x, GROUND_EYE_HEIGHT, startPos.z);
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
      onSetFlatWorld?.(false);
      onSetMistOpacity?.(0);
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
  }, [cameraState, camera, povStateRef, onTransitionComplete, onSetFlatWorld, onSetMistOpacity]);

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
      const { right, quat, lookDir, lookTarget } = scratch.current;
      const upAxis = pov.normal.set(0, 1, 0);

      // Steer butterfly left/right around world Y
      if (Math.abs(steerInput) > 0.01) {
        const turnSpeed = 1.9;
        quat.setFromAxisAngle(upAxis, -steerInput * turnSpeed * dt);
        pov.forward.applyQuaternion(quat);
        pov.forward.y = 0;
        pov.forward.normalize();
      }

      // Cruise forward across infinite flat garden; W/S adjusts speed
      const baseSpeed = 2.6;
      const speed = THREE.MathUtils.clamp(
        baseSpeed + throttleInput * 1.8,
        0.7,
        5.2
      );
      pov.position.x += pov.forward.x * speed * dt;
      pov.position.z += pov.forward.z * speed * dt;

      const t = clock.getElapsedTime();
      const butterflyAltitude = BUTTERFLY_POV_ALTITUDE + Math.sin(t * 3.2) * 0.055;
      pov.position.y = butterflyAltitude;

      const flutterBob = Math.sin(t * 5.2) * 0.02;
      camera.position.set(
        pov.position.x,
        pov.position.y + 0.16 + flutterBob,
        pov.position.z
      );
      camera.up.set(0, 1, 0);

      right.crossVectors(pov.forward, upAxis).normalize();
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

      const forward = playerForwardRef.current;
      forward.y = 0;
      if (forward.lengthSq() < 0.0001) forward.set(0, 0, -1);
      forward.normalize();

      const { right, moveDir, quat, lookDir, lookTarget } = scratch.current;
      const upAxis = playerNormalRef.current.set(0, 1, 0);
      right.crossVectors(forward, upAxis).normalize();

      if (Math.abs(forwardInput) > 0.01 || Math.abs(strafeInput) > 0.01) {
        moveDir
          .set(0, 0, 0)
          .addScaledVector(forward, forwardInput)
          .addScaledVector(right, strafeInput);

        const mag = Math.min(1, moveDir.length());
        if (mag > 0.01) {
          moveDir.normalize();
          const dt = Math.min(delta, 0.05);
          const walkSpeed = GROUND_WALK_SPEED * 1.35;
          camera.position.x += moveDir.x * walkSpeed * mag * dt;
          camera.position.z += moveDir.z * walkSpeed * mag * dt;
        }
      }

      camera.position.y = GROUND_EYE_HEIGHT;
      camera.up.set(0, 1, 0);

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
