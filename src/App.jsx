import { useCallback, useEffect, useRef, useState } from 'react';
import SpaceScene from './components/SpaceScene';
import MobileJoystick from './components/MobileJoystick';
import FlowerInfoCard from './components/FlowerInfoCard';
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

  const handleTransitionComplete = useCallback(() => {
    setIsTransitioning(false);
  }, []);

  const handleSelectFlower = useCallback((flower) => {
    setSelectedFlower(flower);
  }, []);

  const handleClearSelection = useCallback(() => {
    setSelectedFlower(null);
  }, []);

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

      {/* Top-Left Back to Orbit Button (GROUND_WALK) */}
      {cameraState === CAMERA_STATES.GROUND_WALK && !isTransitioning && (
        <button
          type="button"
          onClick={handleBackToOrbit}
          className="fixed top-5 left-5 z-30 flex items-center gap-2 rounded-full border border-white/20 bg-slate-950/60 px-4 py-2 text-xs font-medium tracking-wide text-sky-100 shadow-lg backdrop-blur-md transition hover:border-sky-300/45 hover:bg-slate-900/75 active:scale-95 cursor-pointer"
        >
          <span aria-hidden="true">←</span>
          <span>Back to Orbit</span>
        </button>
      )}

      {/* Mobile Virtual Joystick (GROUND_WALK on touch devices) */}
      {cameraState === CAMERA_STATES.GROUND_WALK &&
        !isTransitioning &&
        isTouchDevice && <MobileJoystick joystickRef={joystickRef} />}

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
      {cameraState === CAMERA_STATES.GROUND_WALK &&
        !isTransitioning &&
        !selectedFlower && (
          <div className="pointer-events-none fixed inset-x-0 bottom-6 flex justify-center px-4">
            <div className="rounded-full border border-white/10 bg-slate-950/50 px-4 py-1.5 text-xs tracking-wide text-slate-300/85 backdrop-blur-md">
              {isTouchDevice
                ? 'Joystick to walk · Drag to look · Tap a flower'
                : 'WASD / Arrows to walk · Drag to look · Click a flower'}
            </div>
          </div>
        )}
    </div>
  );
}
