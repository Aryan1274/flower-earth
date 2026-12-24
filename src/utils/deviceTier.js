/**
 * Detects device capability to scale GPU/memory load smoothly on 4GB RAM mobile
 * devices while keeping desktop visuals rich.
 */
function detectMobileTier() {
  if (typeof window === 'undefined') {
    return { isMobile: false, isLowMemory: false };
  }

  const ua = navigator.userAgent || '';
  const uaMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const touch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const smallScreen = window.innerWidth <= 900;
  const isMobile = uaMobile || (touch && smallScreen);

  const mem = navigator.deviceMemory; // undefined in Safari/Firefox, 2/4/8 in Chromium
  const cores = navigator.hardwareConcurrency || 4;
  const isLowMemory = (typeof mem === 'number' && mem <= 4) || (isMobile && cores <= 6);

  return { isMobile, isLowMemory };
}

const { isMobile, isLowMemory } = detectMobileTier();

export const QUALITY = {
  isMobile,
  isLowMemory,
  // Clamp DPR on mobile so 3x screens don't render 9x pixels
  dpr: isMobile ? [1, isLowMemory ? 1.25 : 1.5] : [1, 2],
  antialias: !isLowMemory,

  // Globe (Space / Orbit) counts
  earthSegments: isMobile ? 64 : 96,
  atmosphereSegments: isMobile ? 32 : 64,
  earthTexWidth: isMobile ? 512 : 1024,
  earthTexHeight: isMobile ? 256 : 512,
  globeGrassCount: isMobile ? 16000 : 48000,
  globeGrassBlades: isMobile ? 4 : 6,
  globeFlowerCandidates: isMobile ? 12000 : 28000,
  globeSpriteCount: isMobile ? 3000 : 7500,
  starCount: isMobile ? 1100 : 2600,
  globeButterflyCount: isMobile ? 40 : 90,
  anisotropy: isMobile ? 1 : 4,

  // Infinite Flat Garden (Landed) counts
  flatGrassCount: isMobile ? 3200 : 7000,
  flatFlowerCount: isMobile ? 1100 : 2200,
  flatSpriteCount: isMobile ? 650 : 1400,
  flatButterflyCount: isMobile ? 22 : 45,
  fireflyCount: isMobile ? 85 : 165,
};
