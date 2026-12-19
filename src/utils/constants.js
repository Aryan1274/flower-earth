export const EARTH_RADIUS = 5;

export const CAMERA_STATES = {
  SPACE: 'SPACE',
  ORBIT: 'ORBIT',
  GROUND_WALK: 'GROUND_WALK',
  BUTTERFLY_FLY: 'BUTTERFLY_FLY',
};

export const SPACE_CAMERA_POS = [0, 3.2, 22];
export const ORBIT_CAMERA_POS = [0, 2.2, 11.2];
export const ORBIT_DEFAULT_RADIUS = 11.4;

export const ORBIT_MIN_DISTANCE = 5.6;
export const ORBIT_MAX_DISTANCE = 19;

// Zooming closer than this in ORBIT triggers landing into GROUND_WALK
export const GROUND_LAND_THRESHOLD = 6.35;
export const GROUND_EYE_HEIGHT = 0.28;
export const GROUND_WALK_SPEED = 1.45;
