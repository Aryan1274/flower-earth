import { useCallback, useState } from 'react';
import SpaceScene from './components/SpaceScene';
import { CAMERA_STATES } from './utils/constants';

export default function App() {
  const [cameraState, setCameraState] = useState(CAMERA_STATES.SPACE);
  const [isTransitioning, setIsTransitioning] = useState(false);

  const handleEarthClick = useCallback(() => {
    if (cameraState !== CAMERA_STATES.SPACE || isTransitioning) return;
    setIsTransitioning(true);
    setCameraState(CAMERA_STATES.ORBIT);
  }, [cameraState, isTransitioning]);

  const handleTransitionComplete = useCallback(() => {
    setIsTransitioning(false);
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#03050c]">
      <SpaceScene
        cameraState={cameraState}
        isTransitioning={isTransitioning}
        onEarthClick={handleEarthClick}
        onTransitionComplete={handleTransitionComplete}
      />

      {/* SPACE Mode Hint */}
      {cameraState === CAMERA_STATES.SPACE && !isTransitioning && (
        <div className="pointer-events-none fixed inset-x-0 bottom-10 flex justify-center px-4">
          <div className="animate-pulse-soft rounded-full border border-sky-300/25 bg-slate-950/60 px-6 py-2.5 text-sm font-medium tracking-wide text-sky-100 shadow-[0_0_25px_rgba(86,200,255,0.18)] backdrop-blur-md">
            Tap Earth to Enter
          </div>
        </div>
      )}

      {/* ORBIT Mode Subtle Controls Hint */}
      {cameraState === CAMERA_STATES.ORBIT && !isTransitioning && (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 flex justify-center px-4">
          <div className="rounded-full border border-white/10 bg-slate-950/50 px-4 py-1.5 text-xs tracking-wide text-slate-300/85 backdrop-blur-md">
            Drag to rotate · Scroll or pinch to zoom
          </div>
        </div>
      )}
    </div>
  );
}
