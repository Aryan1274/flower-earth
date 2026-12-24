import * as THREE from 'three';

// Full 24-hour cycle completes in 120 seconds (2 minutes)
export const DAY_CYCLE_DURATION_SECONDS = 120;
// Start around 15:00 (3:00 PM) so user sees pleasant daylight, then sunset, moon, & fireflies soon
export const INITIAL_HOUR = 15.0;

const SKY_KEYFRAMES = [
  { h: 0.0, zenith: '#030714', horizon: '#0b1630', fog: '#081126' }, // Midnight
  { h: 4.5, zenith: '#060c1f', horizon: '#142242', fog: '#0e1933' }, // Pre-dawn
  { h: 6.0, zenith: '#2c4875', horizon: '#f59e7a', fog: '#9c7882' }, // Sunrise
  { h: 7.5, zenith: '#4a90d9', horizon: '#ffd2a6', fog: '#b5cfe8' }, // Early morning
  { h: 10.0, zenith: '#58a8ea', horizon: '#cceaff', fog: '#bfe2fa' }, // Morning
  { h: 13.5, zenith: '#4ea2e8', horizon: '#d4efff', fog: '#c5e6fc' }, // Afternoon
  { h: 17.0, zenith: '#4b86c9', horizon: '#ffcf96', fog: '#d9beab' }, // Late afternoon
  { h: 18.5, zenith: '#2d3a6e', horizon: '#f07b67', fog: '#7c5670' }, // Sunset
  { h: 20.0, zenith: '#0a1229', horizon: '#1d2b4f', fog: '#111b36' }, // Dusk
  { h: 24.0, zenith: '#030714', horizon: '#0b1630', fog: '#081126' }, // Midnight wrap
];

const _c1 = new THREE.Color();
const _c2 = new THREE.Color();

function sampleSkyColors(hour, outZenith, outHorizon, outFog) {
  let prev = SKY_KEYFRAMES[0];
  let next = SKY_KEYFRAMES[SKY_KEYFRAMES.length - 1];

  for (let i = 0; i < SKY_KEYFRAMES.length - 1; i++) {
    if (hour >= SKY_KEYFRAMES[i].h && hour <= SKY_KEYFRAMES[i + 1].h) {
      prev = SKY_KEYFRAMES[i];
      next = SKY_KEYFRAMES[i + 1];
      break;
    }
  }

  const span = Math.max(0.001, next.h - prev.h);
  const t = THREE.MathUtils.smoothstep((hour - prev.h) / span, 0, 1);

  _c1.set(prev.zenith);
  _c2.set(next.zenith);
  outZenith.copy(_c1).lerp(_c2, t);

  _c1.set(prev.horizon);
  _c2.set(next.horizon);
  outHorizon.copy(_c1).lerp(_c2, t);

  _c1.set(prev.fog);
  _c2.set(next.fog);
  outFog.copy(_c1).lerp(_c2, t);
}

/**
 * Computes current simulated hour [0, 24) from elapsed seconds.
 */
export function getHourFromElapsed(elapsedSeconds) {
  const offsetHours = (elapsedSeconds / DAY_CYCLE_DURATION_SECONDS) * 24;
  return (INITIAL_HOUR + offsetHours) % 24;
}

/**
 * Formats hour [0, 24) as "HH:MM AM/PM"
 */
export function formatHour24(hour) {
  const h24 = Math.floor(hour) % 24;
  const mins = Math.floor((hour - Math.floor(hour)) * 60);
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${period}`;
}

/**
 * Updates a pre-allocated state object with all lighting, celestial, and atmospheric
 * values for the given 24-hour timestamp.
 */
export function computeDayNightState(hour, out) {
  sampleSkyColors(hour, out.skyZenith, out.skyHorizon, out.fogColor);

  // Sun angle: 06:00 = 0 (east horizon), 12:00 = PI/2 (zenith), 18:00 = PI (west horizon)
  const sunAngle = ((hour - 6) / 24) * Math.PI * 2;
  const sunSin = Math.sin(sunAngle);
  const sunCos = Math.cos(sunAngle);

  // Moon is opposite to the sun
  const moonSin = -sunSin;
  const moonCos = -sunCos;

  out.sunDir.set(sunCos * 0.85, sunSin, -0.35).normalize();
  out.moonDir.set(moonCos * 0.85, moonSin, 0.32).normalize();

  // Daylight factor: 0 at night, 1 at midday
  const dayFactor = THREE.MathUtils.clamp((sunSin + 0.14) / 0.42, 0, 1);
  const nightFactor = 1 - dayFactor;

  out.dayFactor = dayFactor;
  out.nightFactor = nightFactor;

  // Soft Sun light (user specifically requested sun light NOT be too strong/harsh)
  const sunWarmth = THREE.MathUtils.clamp(1 - Math.abs(sunSin - 0.15) * 1.4, 0, 1);
  _c1.set('#fff6e0').lerp(_c2.set('#ffb884'), sunWarmth * 0.65);
  out.sunLightColor.copy(_c1);
  out.sunLightIntensity = THREE.MathUtils.lerp(0.0, 0.92, Math.pow(Math.max(0, sunSin), 0.55));

  // Soft Moonlight at night (enough to see flower colors clearly)
  out.moonLightIntensity = THREE.MathUtils.lerp(0.0, 0.48, Math.max(0, moonSin));

  // Ambient & Hemisphere fill so meadow stays lush day and night
  out.ambientIntensity = THREE.MathUtils.lerp(0.42, 0.48, dayFactor);
  _c1.set('#5573ad').lerp(_c2.set('#d8ecff'), dayFactor);
  out.ambientColor.copy(_c1);

  out.hemiIntensity = THREE.MathUtils.lerp(0.42, 0.52, dayFactor);
  _c1.set('#5b7ec2').lerp(_c2.set('#b8e2ff'), dayFactor);
  out.hemiSkyColor.copy(_c1);
  _c1.set('#1f3825').lerp(_c2.set('#355c2e'), dayFactor);
  out.hemiGroundColor.copy(_c1);

  // Celestial disc opacities
  out.sunOpacity = THREE.MathUtils.smoothstep(sunSin, -0.06, 0.12);
  out.moonOpacity = THREE.MathUtils.smoothstep(moonSin, -0.06, 0.15);

  // Stars & Fireflies fade in at dusk/night
  out.starOpacity = THREE.MathUtils.smoothstep(nightFactor, 0.35, 0.85);
  out.fireflyOpacity = THREE.MathUtils.smoothstep(nightFactor, 0.42, 0.88);

  return out;
}
