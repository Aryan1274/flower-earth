import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import SpaceScene from './components/SpaceScene';
import MobileJoystick from './components/MobileJoystick';
import FlowerInfoCard from './components/FlowerInfoCard';
import PixelFriendCard from './components/PixelFriendCard';
import ButterflyOverlay from './components/ButterflyOverlay';
import SearchBar from './components/SearchBar';
import { FLOWERS_DATA } from './data/flowersData';
import { FRIENDS_DATA } from './data/friendsData';
import { CAMERA_STATES } from './utils/constants';
import { generateMixedFlowerInstances } from './utils/flowerInstances';

function hashNameToIndex(name, max) {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % max;
}

export default function App() {
  const [cameraState, setCameraState] = useState(CAMERA_STATES.SPACE);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [selectedFlower, setSelectedFlower] = useState(null);
  const [activeFriend, setActiveFriend] = useState(null);
  const [gatherTarget, setGatherTarget] = useState(null);
  const [flyTarget, setFlyTarget] = useState(null);
  const [bouquetKey, setBouquetKey] = useState(0);
  const [searchNotFound, setSearchNotFound] = useState(false);

  const joystickRef = useRef({ x: 0, y: 0 });
  const notFoundTimerRef = useRef(null);
  const flowerData = useMemo(() => generateMixedFlowerInstances(), []);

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
    if (
      (cameraState !== CAMERA_STATES.GROUND_WALK &&
        cameraState !== CAMERA_STATES.SPACE_BOUQUET) ||
      isTransitioning
    ) {
      return;
    }
    joystickRef.current = { x: 0, y: 0 };
    setSelectedFlower(null);
    setActiveFriend(null);
    setGatherTarget(null);
    setIsTransitioning(true);
    setCameraState(CAMERA_STATES.ORBIT);
  }, [cameraState, isTransitioning]);

  const handleToggleButterflyPOV = useCallback(() => {
    if (isTransitioning) return;
    if (cameraState === CAMERA_STATES.GROUND_WALK) {
      joystickRef.current = { x: 0, y: 0 };
      setSelectedFlower(null);
      setActiveFriend(null);
      setGatherTarget(null);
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
    setActiveFriend(null);
    setGatherTarget(null);
    setSelectedFlower(flower);
  }, []);

  const handleClearSelection = useCallback(() => {
    setSelectedFlower(null);
    setActiveFriend(null);
    setGatherTarget(null);
  }, []);

  const handleSearch = useCallback(
    (rawQuery) => {
      const q = rawQuery.trim().toLowerCase();
      if (!q) return;

      // 1. Check Friends Dedication first (case-insensitive, hidden from autocomplete)
      const friendMatch = FRIENDS_DATA.find(
        (f) =>
          f.name.trim().toLowerCase() === q ||
          (f.aliases && f.aliases.includes(q))
      );

      if (friendMatch) {
        if (friendMatch.type === 'bouquet') {
          setSearchNotFound(false);
          setSelectedFlower(null);
          setGatherTarget(null);
          setActiveFriend(friendMatch);
          setBouquetKey((k) => k + 1);
          setIsTransitioning(true);
          setCameraState(CAMERA_STATES.SPACE_BOUQUET);
          return;
        }

        const spot = flowerData.byFriendName[friendMatch.name.toLowerCase()];
        if (spot) {
          setSearchNotFound(false);
          setActiveFriend(friendMatch);
          setSelectedFlower({
            ...spot.flowerMeta,
            instanceId: spot.index,
            isFriendSpecial: true,
          });
          setGatherTarget({ position: spot.pos, normal: spot.normal });
          setIsTransitioning(true);
          setCameraState(CAMERA_STATES.GROUND_WALK);
          setFlyTarget({
            normal: spot.normal,
            flowerPos: spot.pos,
            key: Date.now(),
          });
          return;
        }
      }

      // 2. Check Flower varieties (English or Hindi, case-insensitive exact then partial)
      const flowerMatch =
        FLOWERS_DATA.find(
          (fl) =>
            fl.name.toLowerCase() === q ||
            fl.hindiName === rawQuery.trim() ||
            fl.id.toLowerCase() === q
        ) ||
        FLOWERS_DATA.find(
          (fl) =>
            fl.name.toLowerCase().includes(q) ||
            fl.hindiName.includes(rawQuery.trim())
        );

      if (flowerMatch) {
        const list = flowerData.byFlowerId[flowerMatch.id];
        if (list && list.length > 0) {
          const pick = list[Math.floor(Math.random() * list.length)];
          const pos = new THREE.Vector3();
          pick.matrix.decompose(pos, new THREE.Quaternion(), new THREE.Vector3());
          const normal = pos.clone().normalize();

          setSearchNotFound(false);
          setActiveFriend(null);
          setGatherTarget(null);
          setSelectedFlower({
            ...flowerMatch,
            archetype: pick.archetype,
            instanceId: pick.index,
          });
          setIsTransitioning(true);
          setCameraState(CAMERA_STATES.GROUND_WALK);
          setFlyTarget({ normal, flowerPos: pos, key: Date.now() });
          return;
        }
      }

      // 3. Not found feedback
      setSearchNotFound(true);
      if (notFoundTimerRef.current) clearTimeout(notFoundTimerRef.current);
      notFoundTimerRef.current = setTimeout(() => setSearchNotFound(false), 2200);
    },
    [flowerData]
  );

  const isGroundWalk = cameraState === CAMERA_STATES.GROUND_WALK;
  const isButterflyFly = cameraState === CAMERA_STATES.BUTTERFLY_FLY;
  const isSpaceBouquet = cameraState === CAMERA_STATES.SPACE_BOUQUET;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#03050c]">
      <SpaceScene
        cameraState={cameraState}
        isTransitioning={isTransitioning}
        joystickRef={joystickRef}
        flowerData={flowerData}
        selectedFlower={selectedFlower}
        gatherTarget={gatherTarget}
        flyTarget={flyTarget}
        bouquetKey={bouquetKey}
        onEarthClick={handleEarthClick}
        onSelectFlower={handleSelectFlower}
        onClearSelection={handleClearSelection}
        onTriggerGroundWalk={handleTriggerGroundWalk}
        onTransitionComplete={handleTransitionComplete}
      />

      {/* Top-Right Search Box (no friend autocomplete) */}
      <SearchBar onSearch={handleSearch} notFound={searchNotFound} />

      {/* Screen-edge subtle glowing wing-flaps in Butterfly POV */}
      <ButterflyOverlay active={isButterflyFly && !isTransitioning} />

      {/* Top-Left Controls (GROUND_WALK, BUTTERFLY_FLY & SPACE_BOUQUET) */}
      {(isGroundWalk || isButterflyFly || isSpaceBouquet) && !isTransitioning && (
        <div className="fixed top-5 left-5 z-30 flex flex-wrap items-center gap-2.5">
          {(isGroundWalk || isSpaceBouquet) && (
            <button
              type="button"
              onClick={handleBackToOrbit}
              className="flex items-center gap-2 rounded-full border border-white/20 bg-slate-950/60 px-4 py-2 text-xs font-medium tracking-wide text-sky-100 shadow-lg backdrop-blur-md transition hover:border-sky-300/45 hover:bg-slate-900/75 active:scale-95 cursor-pointer"
            >
              <span aria-hidden="true">←</span>
              <span>Back to Orbit</span>
            </button>
          )}

          {!isSpaceBouquet && (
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
          )}
        </div>
      )}

      {/* Mobile Virtual Joystick (GROUND_WALK & BUTTERFLY_FLY on touch devices) */}
      {(isGroundWalk || isButterflyFly) && !isTransitioning && isTouchDevice && (
        <MobileJoystick joystickRef={joystickRef} />
      )}

      {/* Friend Pixel-Art Card OR Normal Flower Info Card */}
      {activeFriend ? (
        <PixelFriendCard
          friend={activeFriend}
          flowerColor={selectedFlower?.color}
          alignRight={isSpaceBouquet}
        />
      ) : (
        <FlowerInfoCard flower={selectedFlower} />
      )}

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
      {isGroundWalk &&
        !isTransitioning &&
        !selectedFlower &&
        !activeFriend && (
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
            {isTouchDevice
              ? 'Joystick to steer & speed · Drag screen to turn & look'
              : 'A/D or Drag to steer · W/S to adjust speed · Butterfly POV'}
          </div>
        </div>
      )}
    </div>
  );
}
