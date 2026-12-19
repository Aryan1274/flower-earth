export const EARTH_RADIUS = 11;

export const CAMERA_STATES = {
  SPACE: 'SPACE',
  ORBIT: 'ORBIT',
  GROUND_WALK: 'GROUND_WALK',
  BUTTERFLY_FLY: 'BUTTERFLY_FLY',
  SPACE_BOUQUET: 'SPACE_BOUQUET',
};

export const SPACE_CAMERA_POS = [0, 7.0, 48];
export const ORBIT_CAMERA_POS = [0, 4.8, 24.5];
export const ORBIT_DEFAULT_RADIUS = 25.0;

export const ORBIT_MIN_DISTANCE = 12.2;
export const ORBIT_MAX_DISTANCE = 42;

// Zooming closer than this in ORBIT triggers landing into GROUND_WALK
export const GROUND_LAND_THRESHOLD = 13.6;
export const GROUND_EYE_HEIGHT = 0.58;
export const GROUND_WALK_SPEED = 2.25;

// Butterfly POV altitude above ground
export const BUTTERFLY_MIN_ALTITUDE = 0.88;
export const BUTTERFLY_POV_ALTITUDE = 0.96;
