export const EARTH_RADIUS = 22;

export const CAMERA_STATES = {
  SPACE: 'SPACE',
  ORBIT: 'ORBIT',
  GROUND_WALK: 'GROUND_WALK',
  BUTTERFLY_FLY: 'BUTTERFLY_FLY',
  SPACE_BOUQUET: 'SPACE_BOUQUET',
};

export const SPACE_CAMERA_POS = [0, 13.0, 92];
export const ORBIT_CAMERA_POS = [0, 9.5, 48];
export const ORBIT_DEFAULT_RADIUS = 48.0;

export const ORBIT_MIN_DISTANCE = 24.5;
export const ORBIT_MAX_DISTANCE = 82;

// Zooming closer than this in ORBIT triggers landing into GROUND_WALK
export const GROUND_LAND_THRESHOLD = 27.2;
export const GROUND_EYE_HEIGHT = 1.05; // Raised to previous Butterfly POV level
export const GROUND_WALK_SPEED = 3.2;

// Butterfly POV altitude above ground (higher sweeping aerial view)
export const BUTTERFLY_MIN_ALTITUDE = 1.55;
export const BUTTERFLY_POV_ALTITUDE = 1.72;
