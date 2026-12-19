import { useCallback, useEffect, useRef, useState } from 'react';
import SpaceScene from './components/SpaceScene';
import MobileJoystick from './components/MobileJoystick';
import FlowerInfoCard from './components/FlowerInfoCard';
import ButterflyOverlay from './components/ButterflyOverlay';
import { CAMERA_STATES } from './utils/constants';

export default function App() {
  const [cameraState, setCameraState] = useState(CAMERA_STATES.SPACE);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [selectedFlower, setSelectedFlower] = useState(null);
  const joystickRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const touch =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);
    setIsTouchDevice(touch);
  }, []);

  const handleEarthClick = useCallback(() => {
    if (cameraState !== CAMERA_STATES.SPACE || isTransitioning) return;
    setIsTransitioning(true);
    setCameraState(CAMERA_STATES.ORBIT);
  }, [cameraState, isTransitioning]);

  const handleTriggerGroundWalk = useCallback(() => {
    if (cameraState !== CAMERA_STATES.ORBIT || isTransitioning) return;
    setIsTransitioning(true);
    setCameraState(CAMERA_STATES.GROUND_WALK);
  }, [cameraState, isTransitioning]);

  const handleBackToOrbit = useCallback(() => {
    if (cameraState !== CAMERA_STATES.GROUND_WALK || isTransitioning) return;
    joystickRef.current = { x: 0, y: 0 };
    setIsTransitioning(true);
    setCameraState(CAMERA_STATES.ORBIT);
  }, [cameraState, isTransitioning]);

  const handleToggleButterflyPOV = useCallback(() => {
    if (isTransitioning) return;
    if (cameraState === CAMERA_STATES.GROUND_WALK) {
      joystickRef.current = { x: 0, y: 0 };
      setSelectedFlower(null);
      setIsTransitioning(true);
      setCameraState(CAMERA_STATES.BUTTERFLY_FLY);
    } else if (cameraState === CAMERA_STATES.BUTTERFLY_FLY) {
      setIsTransitioning(true);
      setCameraState(CAMERA_STATES.GROUND_WALK);
    }
  }, [cameraState, isTransitioning]);

  const handleTransitionComplete = useCallback(() => {
    setIsTransitioning(false);
  }, []);

  const handleSelectFlower = useCallback((flower) => {
    setSelectedFlower(flower);
  }, []);

  const handleClearSelection = useCallback(() => {
    setSelectedFlower(null);
  }, []);

  const isGroundWalk = cameraState === CAMERA_STATES.GROUND_WALK;
  const isButterflyFly = cameraState === CAMERA_STATES.BUTTERFLY_FLY;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#03050c]">
      <SpaceScene
        cameraState={cameraState}
        isTransitioning={isTransitioning}
        joystickRef={joystickRef}
        selectedFlower={selectedFlower}
        onEarthClick={handleEarthClick}
        onSelectFlower={handleSelectFlower}
        onClearSelection={handleClearSelection}
        onTriggerGroundWalk={handleTriggerGroundWalk}
        onTransitionComplete={handleTransitionComplete}
      />

      {/* Screen-edge subtle glowing wing-flaps in Butterfly POV */}
      <ButterflyOverlay active={isButterflyFly && !isTransitioning} />

      {/* Top-Left Controls (GROUND_WALK & BUTTERFLY_FLY) */}
      {(isGroundWalk || isButterflyFly) && !isTransitioning && (
        <div className="fixed top-5 left-5 z-30 flex flex-wrap items-center gap-2.5">
          {isGroundWalk && (
            <button
              type="button"
              onClick={handleBackToOrbit}
              className="flex items-center gap-2 rounded-full border border-white/20 bg-slate-950/60 px-4 py-2 text-xs font-medium tracking-wide text-sky-100 shadow-lg backdrop-blur-md transition hover:border-sky-300/45 hover:bg-slate-900/75 active:scale-95 cursor-pointer"
            >
              <span aria-hidden="true">←</span>
              <span>Back to Orbit</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleButterflyPOV}
            className="flex items-center gap-2 rounded-full border border-cyan-300/35 bg-slate-950/65 px-4 py-2 text-xs font-medium tracking-wide text-cyan-100 shadow-[0_0_18px_rgba(103,232,249,0.2)] backdrop-blur-md transition hover:border-cyan-300/65 hover:bg-slate-900/80 active:scale-95 cursor-pointer"
          >
            <span aria-hidden="true">🦋</span>
            <span>
              {isButterflyFly ? 'Switch to Walk POV' : 'Switch to Butterfly POV'}
            </span>
          </button>
        </div>
      )}

      {/* Mobile Virtual Joystick (GROUND_WALK on touch devices) */}
      {isGroundWalk && !isTransitioning && isTouchDevice && (
        <MobileJoystick joystickRef={joystickRef} />
      )}

      {/* Selected Flower Glassmorphism Info Card */}
      <FlowerInfoCard flower={selectedFlower} />

      {/* SPACE Mode Hint */}
      {cameraState === CAMERA_STATES.SPACE && !isTransitioning && (
        <div className="pointer-events-none fixed inset-x-0 bottom-10 flex justify-center px-4">
          <div className="animate-pulse-soft rounded-full border border-sky-300/25 bg-slate-950/60 px-6 py-2.5 text-sm font-medium tracking-wide text-sky-100 shadow-[0_0_25px_rgba(86,200,255,0.18)] backdrop-blur-md">
            Tap Earth to Enter
          </div>
        </div>
      )}

      {/* ORBIT Mode Hint */}
      {cameraState === CAMERA_STATES.ORBIT &&
        !isTransitioning &&
        !selectedFlower && (
          <div className="pointer-events-none fixed inset-x-0 bottom-6 flex justify-center px-4">
            <div className="rounded-full border border-white/10 bg-slate-950/50 px-4 py-1.5 text-xs tracking-wide text-slate-300/85 backdrop-blur-md">
              Drag to rotate · Tap any flower · Zoom in closely to land
            </div>
          </div>
        )}

      {/* GROUND_WALK Mode Hint */}
      {isGroundWalk && !isTransitioning && !selectedFlower && (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 flex justify-center px-4">
          <div className="rounded-full border border-white/10 bg-slate-950/50 px-4 py-1.5 text-xs tracking-wide text-slate-300/85 backdrop-blur-md">
            {isTouchDevice
              ? 'Joystick to walk · Drag to look · Tap a flower'
              : 'WASD / Arrows to walk · Drag to look · Click a flower'}
          </div>
        </div>
      )}

      {/* BUTTERFLY_FLY Mode Hint */}
      {isButterflyFly && !isTransitioning && (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 flex justify-center px-4">
          <div className="rounded-full border border-cyan-300/20 bg-slate-950/55 px-4 py-1.5 text-xs tracking-wide text-cyan-100/90 backdrop-blur-md">
            Gliding above the flower canopy · Butterfly POV
          </div>
        </div>
      )}
    </div>
  );
}
