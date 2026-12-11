export const GAME_DIMENSIONS = Object.freeze({
  WIDTH: 1280,
  HEIGHT: 720
});

export const SCENE_KEYS = Object.freeze({
  BOOT: 'BootScene',
  TITLE: 'TitleScene',
  WORKSHOP: 'WorkshopScene',
  RESULT: 'ResultScene'
});

export const ROOM_FRICTION_STATES = Object.freeze({
  ZERO_FRICTION: 'ZERO_FRICTION',
  HIGH_FRICTION: 'HIGH_FRICTION'
});

export const MIRA_EXPRESSIONS = Object.freeze({
  NEUTRAL: 'neutral',
  HAPPY: 'happy',
  ALERT: 'alert',
  EXPLAINING: 'explaining'
});

export const LEVEL_DEFINITIONS = Object.freeze([
  Object.freeze({
    id: 1,
    code: 'LV-01',
    name: 'Resonance Foundry',
    defaultRoomState: ROOM_FRICTION_STATES.ZERO_FRICTION,
    initialOhms: 30,
    targetOhms: 48,
    toleranceOhms: 2,
    targetDeliveries: 5,
    timeLimitSeconds: 120,
    spawnIntervalMs: 3600,
    obstacleCount: 2,
    obstacleSpeed: 1.0
  }),
  Object.freeze({
    id: 2,
    code: 'LV-02',
    name: 'Overdrive Dampener Bay',
    defaultRoomState: ROOM_FRICTION_STATES.HIGH_FRICTION,
    initialOhms: 42,
    targetOhms: 82,
    toleranceOhms: 2,
    targetDeliveries: 6,
    timeLimitSeconds: 120,
    spawnIntervalMs: 3100,
    obstacleCount: 2,
    obstacleColumns: Object.freeze([340, 820]),
    obstacleSpeed: 0.95,
    conveyorSpeedScale: 0.85
  })
]);

export const RHEOSTAT_LIMITS = Object.freeze({
  MIN_OHMS: 0,
  MAX_OHMS: 100,
  FINE_STEP_OHMS: 1,
  COARSE_STEP_OHMS: 5,
  STEP_OHMS: 10,
  BASE_VOLTAGE: 240,
  MIN_MOTOR_SPEED: 50,
  MAX_MOTOR_SPEED: 225,
  RESISTANCE_SMOOTH_RATE: 8.0
});

export const CONVEYOR_PHYSICS = Object.freeze({
  MAX_DELTA_SECONDS: 0.05,
  MIN_SAFE_SPACING: 48,
  WARNING_BUFFER: 22,
  HIGH_FRICTION_SPEED_MULT: 0.65,
  ZERO_FRICTION_SPEED_MULT: 1.35,
  HIGH_FRICTION_BELT_RESPONSE: 11.5,
  ZERO_FRICTION_BELT_RESPONSE: 2.4,
  HIGH_FRICTION_OBJECT_GRIP: 12.0,
  ZERO_FRICTION_OBJECT_GRIP: 1.45,
  HIGH_FRICTION_DAMPING: 9.0,
  ZERO_FRICTION_DAMPING: 0.35
});

export const CARRIAGE_WEIGHT_PROFILES = Object.freeze([
  Object.freeze({
    id: 'LIGHT',
    label: 'Spruce Light',
    mass: 0.8,
    dragFactor: 1.15,
    momentumFactor: 0.8,
    width: 48,
    height: 28,
    scale: 0.94
  }),
  Object.freeze({
    id: 'STANDARD',
    label: 'Maple Std',
    mass: 1.0,
    dragFactor: 1.0,
    momentumFactor: 1.0,
    width: 48,
    height: 28,
    scale: 1.0
  }),
  Object.freeze({
    id: 'HEAVY',
    label: 'Mahogany Heavy',
    mass: 1.35,
    dragFactor: 0.85,
    momentumFactor: 1.25,
    width: 54,
    height: 30,
    scale: 1.08
  })
]);

export const SIMULATION_RULES = Object.freeze({
  MAX_INTEGRITY: 100,
  COLLISION_INTEGRITY_DAMAGE: 20,
  COLLISION_SCORE_PENALTY: 100,
  COLLISION_COOLDOWN_MS: 1100,
  CALIBRATED_DELIVERY_SCORE: 200,
  EXACT_DELIVERY_BONUS: 50,
  UNPERFECT_DELIVERY_SCORE: 60,
  SAFE_CLEARANCE_SCORE: 50,
  COLLISION_FREE_BONUS: 500,
  TIME_BONUS_PER_SECOND: 10,
  DAMPENER_COOLDOWN_MS: 2200
});

export const GAME_EVENTS = Object.freeze({
  WORKSHOP_STATE_CHANGED: 'workshop:stateChanged',
  RESISTANCE_SET: 'workshop:resistanceSet',
  RESISTANCE_ADJUSTED: 'workshop:resistanceAdjusted',
  ROOM_STATE_TOGGLED: 'workshop:roomStateToggled',
  DAMPENER_TRIGGERED: 'workshop:dampenerTriggered',
  LEVEL_SELECTED: 'workshop:levelSelected',
  MIRA_UPDATED: 'mira:updated',
  AUDIO_MUTED_CHANGED: 'audio:mutedChanged'
});
