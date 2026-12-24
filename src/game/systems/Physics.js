import {
  CONVEYOR_PHYSICS,
  RHEOSTAT_LIMITS,
  ROOM_FRICTION_STATES
} from '../../config/constants.js';

/**
 * Clamps delta time to a safe upper bound so frame spikes never cause
 * sudden position or velocity jumps.
 */
export function clampDeltaSeconds(deltaSeconds) {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
    return 0;
  }
  return Math.min(deltaSeconds, CONVEYOR_PHYSICS.MAX_DELTA_SECONDS);
}

/**
 * Clamps rheostat resistance to the 0-100 range.
 */
export function clampResistance(resistance) {
  const numeric = Number(resistance);
  if (!Number.isFinite(numeric)) {
    return RHEOSTAT_LIMITS.MIN_OHMS;
  }
  return Math.min(
    RHEOSTAT_LIMITS.MAX_OHMS,
    Math.max(RHEOSTAT_LIMITS.MIN_OHMS, numeric)
  );
}

/**
 * Converts resistance (0-100) into a display percentage (0-100%).
 */
export function getResistancePercent(resistance) {
  const clamped = clampResistance(resistance);
  const span = RHEOSTAT_LIMITS.MAX_OHMS - RHEOSTAT_LIMITS.MIN_OHMS;
  if (span <= 0) {
    return 0;
  }
  return Math.round(((clamped - RHEOSTAT_LIMITS.MIN_OHMS) / span) * 100);
}

/**
 * Calculates target conveyor motor speed from resistance (0-100) and room friction.
 * Resistance 0 = maximum motor speed; Resistance 100 = minimum motor speed.
 */
export function computeMotorSpeed(resistance, roomFrictionState, speedScale = 1) {
  const clamped = clampResistance(resistance);
  const ratio =
    (clamped - RHEOSTAT_LIMITS.MIN_OHMS) /
    (RHEOSTAT_LIMITS.MAX_OHMS - RHEOSTAT_LIMITS.MIN_OHMS);

  const baseMotorSpeed =
    RHEOSTAT_LIMITS.MAX_MOTOR_SPEED -
    ratio * (RHEOSTAT_LIMITS.MAX_MOTOR_SPEED - RHEOSTAT_LIMITS.MIN_MOTOR_SPEED);

  const isHighFriction = roomFrictionState === ROOM_FRICTION_STATES.HIGH_FRICTION;
  const frictionMultiplier = isHighFriction
    ? CONVEYOR_PHYSICS.HIGH_FRICTION_SPEED_MULT
    : CONVEYOR_PHYSICS.ZERO_FRICTION_SPEED_MULT;
  const validSpeedScale =
    Number.isFinite(speedScale) && speedScale > 0 ? speedScale : 1;

  return Number((baseMotorSpeed * frictionMultiplier * validSpeedScale).toFixed(1));
}

/**
 * Smoothly interpolates effective rheostat resistance toward target resistance
 * using frame-independent exponential smoothing.
 */
export function stepRheostatResistance(currentResistance, targetResistance, deltaSeconds) {
  const dt = clampDeltaSeconds(deltaSeconds);
  const target = clampResistance(targetResistance);
  const current = clampResistance(currentResistance);
  if (dt <= 0 || Math.abs(target - current) < 0.001) {
    return target;
  }
  const blend = 1 - Math.exp(-RHEOSTAT_LIMITS.RESISTANCE_SMOOTH_RATE * dt);
  return current + (target - current) * blend;
}

/**
 * Computes electrical & conveyor telemetry for the current rheostat state.
 */
export function computeWorkshopTelemetry({
  coilResistanceOhms,
  effectiveResistanceOhms = coilResistanceOhms,
  roomFrictionState,
  targetOhms,
  toleranceOhms,
  speedScale = 1
}) {
  const clampedTarget = clampResistance(coilResistanceOhms);
  const clampedEffective = clampResistance(effectiveResistanceOhms);
  const resistancePercent = getResistancePercent(clampedTarget);

  // Guard against division by zero at 0 Ω while keeping realistic current curve
  const currentAmps = Number(
    (RHEOSTAT_LIMITS.BASE_VOLTAGE / Math.max(10, clampedTarget)).toFixed(2)
  );

  const isHighFriction = roomFrictionState === ROOM_FRICTION_STATES.HIGH_FRICTION;
  const frictionMultiplier = isHighFriction
    ? CONVEYOR_PHYSICS.HIGH_FRICTION_SPEED_MULT
    : CONVEYOR_PHYSICS.ZERO_FRICTION_SPEED_MULT;

  const targetConveyorSpeed = computeMotorSpeed(
    clampedEffective,
    roomFrictionState,
    speedScale
  );
  const deltaOhms = Math.abs(clampedTarget - targetOhms);
  const isCalibrated = deltaOhms <= toleranceOhms;
  const isExactTarget = deltaOhms === 0;
  const harmonicMatch = Math.max(0, Math.round(100 - deltaOhms * 2.4));

  return {
    resistancePercent,
    currentAmps,
    frictionMultiplier,
    targetConveyorSpeed,
    deltaOhms,
    isCalibrated,
    isExactTarget,
    harmonicMatch
  };
}

/**
 * Steps actual conveyor belt speed toward target speed using room-state inertia.
 * ZERO_FRICTION preserves momentum/glide; HIGH_FRICTION damps quickly.
 */
export function stepConveyorSpeed(currentSpeed, targetSpeed, roomFrictionState, deltaSeconds) {
  const safeCurrent = Number.isFinite(currentSpeed) ? currentSpeed : 0;
  const safeTarget = Number.isFinite(targetSpeed) ? targetSpeed : safeCurrent;
  const dt = clampDeltaSeconds(deltaSeconds);
  if (dt <= 0) {
    return Number(safeCurrent.toFixed(1));
  }
  const isHighFriction = roomFrictionState === ROOM_FRICTION_STATES.HIGH_FRICTION;
  const responseRate = isHighFriction
    ? CONVEYOR_PHYSICS.HIGH_FRICTION_BELT_RESPONSE
    : CONVEYOR_PHYSICS.ZERO_FRICTION_BELT_RESPONSE;

  const blend = 1 - Math.exp(-responseRate * dt);
  const nextSpeed = safeCurrent + (safeTarget - safeCurrent) * blend;
  return Number(nextSpeed.toFixed(1));
}

/**
 * Steps a single conveyor object's velocity and position in-place using delta time,
 * object mass/drag/momentum properties, and the current room friction condition.
 * Avoids any per-frame object allocation.
 */
export function stepConveyorObject(obj, beltSpeed, roomFrictionState, deltaSeconds) {
  const dt = clampDeltaSeconds(deltaSeconds);
  if (!obj || dt <= 0) {
    return;
  }

  const safeBeltSpeed = Number.isFinite(beltSpeed) ? beltSpeed : 0;
  const mass = obj.mass > 0 ? obj.mass : 1.0;
  const dragFactor = obj.dragFactor > 0 ? obj.dragFactor : 1.0;
  const momentumFactor = obj.momentumFactor > 0 ? obj.momentumFactor : 1.0;
  const isHighFriction = roomFrictionState === ROOM_FRICTION_STATES.HIGH_FRICTION;

  const currentVx = Number.isFinite(obj.vx) ? obj.vx : safeBeltSpeed;

  if (isHighFriction) {
    // High friction: strong belt grip & damping, low momentum coasting, controlled motion
    const gripRate = (CONVEYOR_PHYSICS.HIGH_FRICTION_OBJECT_GRIP * dragFactor) / Math.sqrt(mass);
    const blend = 1 - Math.exp(-gripRate * dt);
    obj.vx = currentVx + (safeBeltSpeed - currentVx) * blend;
  } else {
    // Zero friction: weak belt grip, heavier objects retain momentum longer
    const gripRate =
      (CONVEYOR_PHYSICS.ZERO_FRICTION_OBJECT_GRIP * dragFactor) / (mass * momentumFactor);
    const blend = 1 - Math.exp(-gripRate * dt);
    const momentumCarry = Math.exp(-CONVEYOR_PHYSICS.ZERO_FRICTION_DAMPING * dt);
    const carriedVx = currentVx * momentumCarry + safeBeltSpeed * (1 - momentumCarry);
    obj.vx = carriedVx + (safeBeltSpeed - carriedVx) * blend;
  }

  // Clamp velocity to non-negative forward conveyor bounds to avoid backward glitches
  const minVx = RHEOSTAT_LIMITS.MIN_MOTOR_SPEED * 0.4;
  const maxVx = RHEOSTAT_LIMITS.MAX_MOTOR_SPEED * CONVEYOR_PHYSICS.ZERO_FRICTION_SPEED_MULT * 1.15;
  if (obj.vx < minVx) {
    obj.vx = minVx;
  } else if (obj.vx > maxVx) {
    obj.vx = maxVx;
  }

  obj.x += obj.vx * dt;
}

/**
 * Returns room physics profile metadata for HUD and MIRA guidance.
 */
export function getRoomPhysicsProfile(roomFrictionState) {
  if (roomFrictionState === ROOM_FRICTION_STATES.HIGH_FRICTION) {
    return {
      label: 'HIGH-FRICTION',
      speedFactorLabel: `${CONVEYOR_PHYSICS.HIGH_FRICTION_SPEED_MULT}x Drag`,
      dampenerDurationMs: 1650,
      inertiaLabel: 'Controlled Brake',
      frictionMultiplier: CONVEYOR_PHYSICS.HIGH_FRICTION_SPEED_MULT
    };
  }
  return {
    label: 'ZERO-FRICTION',
    speedFactorLabel: `${CONVEYOR_PHYSICS.ZERO_FRICTION_SPEED_MULT}x Boost`,
    dampenerDurationMs: 1400,
    inertiaLabel: 'Momentum Glide',
    frictionMultiplier: CONVEYOR_PHYSICS.ZERO_FRICTION_SPEED_MULT
  };
}
