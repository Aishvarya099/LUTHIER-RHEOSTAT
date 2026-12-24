import {
  GAME_EVENTS,
  LEVEL_DEFINITIONS,
  MIRA_EXPRESSIONS,
  ROOM_FRICTION_STATES,
  SIMULATION_RULES
} from '../../config/constants.js';
import { eventBus } from '../../utils/eventBus.js';
import {
  clampDeltaSeconds,
  clampResistance,
  computeWorkshopTelemetry,
  getResistancePercent,
  getRoomPhysicsProfile,
  stepConveyorSpeed,
  stepRheostatResistance
} from '../systems/Physics.js';
import { progressionState } from './ProgressionState.js';

/**
 * Central simulation state for G1605: LUTHIER RHEOSTAT.
 * Manages resistance calibration, conveyor telemetry, room friction mode,
 * 120-second countdown timer, collision cooldowns, integrity, scoring,
 * level progression unlocks, and MIRA guidance state.
 */
export class WorkshopState {
  constructor(initialLevelId = 1) {
    this.level =
      LEVEL_DEFINITIONS.find((entry) => entry.id === initialLevelId) ??
      LEVEL_DEFINITIONS[0];

    this.levelId = this.level.id;
    this.levelCode = this.level.code;
    this.levelName = this.level.name;
    this.targetOhms = this.level.targetOhms;
    this.toleranceOhms = this.level.toleranceOhms;
    this.targetDeliveries = this.level.targetDeliveries;
    this.speedScale = this.level.conveyorSpeedScale ?? 1;

    this.coilResistanceOhms = clampResistance(this.level.initialOhms);
    this.effectiveResistanceOhms = this.coilResistanceOhms;
    this.resistancePercent = getResistancePercent(this.coilResistanceOhms);
    this.roomFrictionState = this.level.defaultRoomState;

    this.timeRemainingSeconds = this.level.timeLimitSeconds;
    this.integrity = SIMULATION_RULES.MAX_INTEGRITY;
    this.score = 0;
    this.calibratedDeliveries = 0;
    this.totalDeliveries = 0;
    this.collisions = 0;
    this.safeClearances = 0;
    this.spacingWarning = false;
    this.warningMessage = '';

    this.dampenerCooldownMs = 0;
    this.dampenerActiveMs = 0;
    this.collisionCooldownMs = 0;

    this.processedDeliveryIds = new Set();
    this.processedClearanceKeys = new Set();

    this.isFinished = false;
    this.outcome = null;
    this.failureReason = null;
    this.timeBonus = 0;
    this.collisionFreeBonus = 0;

    this.miraExpression = MIRA_EXPRESSIONS.EXPLAINING;
    this.miraMessage = `Welcome to ${this.levelCode}! Tune the rheostat to ${this.targetOhms} Ω (±${this.toleranceOhms} Ω) and calibrate ${this.targetDeliveries} soundboards cleanly.`;

    const telemetry = computeWorkshopTelemetry({
      coilResistanceOhms: this.coilResistanceOhms,
      effectiveResistanceOhms: this.effectiveResistanceOhms,
      roomFrictionState: this.roomFrictionState,
      targetOhms: this.targetOhms,
      toleranceOhms: this.toleranceOhms,
      speedScale: this.speedScale
    });

    this.resistancePercent = telemetry.resistancePercent;
    this.currentAmps = telemetry.currentAmps;
    this.targetConveyorSpeed = telemetry.targetConveyorSpeed;
    this.conveyorSpeed = telemetry.targetConveyorSpeed;
    this.harmonicMatch = telemetry.harmonicMatch;
    this.isCalibrated = telemetry.isCalibrated;
    this.isExactTarget = telemetry.isExactTarget;
  }

  recalculateTelemetry() {
    const telemetry = computeWorkshopTelemetry({
      coilResistanceOhms: this.coilResistanceOhms,
      effectiveResistanceOhms: this.effectiveResistanceOhms,
      roomFrictionState: this.roomFrictionState,
      targetOhms: this.targetOhms,
      toleranceOhms: this.toleranceOhms,
      speedScale: this.speedScale
    });

    this.resistancePercent = telemetry.resistancePercent;
    this.currentAmps = telemetry.currentAmps;
    this.targetConveyorSpeed = telemetry.targetConveyorSpeed;
    this.harmonicMatch = telemetry.harmonicMatch;
    this.isCalibrated = telemetry.isCalibrated;
    this.isExactTarget = telemetry.isExactTarget;
  }

  setResistance(nextOhms) {
    if (this.isFinished) {
      return false;
    }
    const numeric = Number(nextOhms);
    if (!Number.isFinite(numeric)) {
      return false;
    }
    const clamped = Math.round(clampResistance(numeric));
    if (clamped === this.coilResistanceOhms) {
      return false;
    }

    const previousCalibrated = this.isCalibrated;
    this.coilResistanceOhms = clamped;
    this.recalculateTelemetry();

    if (this.isExactTarget) {
      this.setMira(
        MIRA_EXPRESSIONS.HAPPY,
        `Exact ${this.targetOhms} Ω harmonic match! Maximum precision bonus active.`
      );
    } else if (this.isCalibrated && !previousCalibrated) {
      this.setMira(
        MIRA_EXPRESSIONS.HAPPY,
        `Resonance locked at ${this.coilResistanceOhms} Ω! Hold near ${this.targetOhms} Ω as soundboards cross the gate.`
      );
    } else if (!this.isCalibrated) {
      const hint =
        this.coilResistanceOhms < this.targetOhms
          ? `Resistance at ${this.coilResistanceOhms} Ω — increase toward ${this.targetOhms} Ω!`
          : `Resistance at ${this.coilResistanceOhms} Ω — reduce toward ${this.targetOhms} Ω!`;
      this.setMira(MIRA_EXPRESSIONS.NEUTRAL, hint);
    }

    this.emitChange();
    return true;
  }

  adjustResistance(deltaOhms) {
    return this.setResistance(this.coilResistanceOhms + deltaOhms);
  }

  toggleRoomFrictionState() {
    if (this.isFinished) {
      return;
    }
    this.roomFrictionState =
      this.roomFrictionState === ROOM_FRICTION_STATES.ZERO_FRICTION
        ? ROOM_FRICTION_STATES.HIGH_FRICTION
        : ROOM_FRICTION_STATES.ZERO_FRICTION;

    this.recalculateTelemetry();

    const profile = getRoomPhysicsProfile(this.roomFrictionState);
    const liftSeconds = (profile.dampenerDurationMs / 1000).toFixed(2);
    if (this.roomFrictionState === ROOM_FRICTION_STATES.HIGH_FRICTION) {
      this.setMira(
        MIRA_EXPRESSIONS.EXPLAINING,
        `${profile.label}: Instant braking & ${profile.speedFactorLabel} conveyor speed for tight obstacle timing.`
      );
    } else {
      this.setMira(
        MIRA_EXPRESSIONS.EXPLAINING,
        `${profile.label}: Momentum glide, ${profile.speedFactorLabel} speed & ${liftSeconds}s Fret Lift!`
      );
    }

    this.emitChange();
  }

  triggerDampener() {
    if (this.isFinished || this.dampenerCooldownMs > 0) {
      return false;
    }
    const profile = getRoomPhysicsProfile(this.roomFrictionState);
    this.dampenerActiveMs = profile.dampenerDurationMs;
    this.dampenerCooldownMs = SIMULATION_RULES.DAMPENER_COOLDOWN_MS;
    this.setMira(
      MIRA_EXPRESSIONS.HAPPY,
      `Fret Lift engaged! Carriages shielded for ${(profile.dampenerDurationMs / 1000).toFixed(2)}s.`
    );
    this.emitChange();
    return true;
  }

  step(deltaMs) {
    if (this.isFinished || !Number.isFinite(deltaMs) || deltaMs <= 0) {
      return;
    }
    const rawDeltaSeconds = deltaMs / 1000;
    const physicsDt = clampDeltaSeconds(rawDeltaSeconds);

    this.timeRemainingSeconds = Math.max(0, this.timeRemainingSeconds - rawDeltaSeconds);
    if (this.dampenerActiveMs > 0) {
      this.dampenerActiveMs = Math.max(0, this.dampenerActiveMs - deltaMs);
    }
    if (this.dampenerCooldownMs > 0) {
      this.dampenerCooldownMs = Math.max(0, this.dampenerCooldownMs - deltaMs);
    }
    if (this.collisionCooldownMs > 0) {
      this.collisionCooldownMs = Math.max(0, this.collisionCooldownMs - deltaMs);
    }

    this.effectiveResistanceOhms = stepRheostatResistance(
      this.effectiveResistanceOhms,
      this.coilResistanceOhms,
      physicsDt
    );
    this.recalculateTelemetry();

    this.conveyorSpeed = stepConveyorSpeed(
      this.conveyorSpeed,
      this.targetConveyorSpeed,
      this.roomFrictionState,
      physicsDt
    );

    if (this.timeRemainingSeconds <= 0) {
      this.finishLevel('failed', 'TIME_EXPIRED');
      return;
    }

    this.emitChange();
  }

  setSpacingWarning(active, message = '') {
    const nextActive = Boolean(active);
    const nextMsg = nextActive ? message : '';
    if (this.spacingWarning === nextActive && this.warningMessage === nextMsg) {
      return;
    }
    this.spacingWarning = nextActive;
    this.warningMessage = nextMsg;
    this.emitChange();
  }

  recordCollision() {
    if (this.isFinished || this.collisionCooldownMs > 0) {
      return false;
    }
    this.collisionCooldownMs = SIMULATION_RULES.COLLISION_COOLDOWN_MS;
    this.collisions += 1;
    this.integrity = Math.max(
      0,
      this.integrity - SIMULATION_RULES.COLLISION_INTEGRITY_DAMAGE
    );
    this.score = Math.max(0, this.score - SIMULATION_RULES.COLLISION_SCORE_PENALTY);

    this.setMira(
      MIRA_EXPRESSIONS.ALERT,
      `Collision! Press SPACE (Fret Lift) over tension gates or switch to HIGH-FRICTION [F] to slow down.`
    );

    if (this.integrity <= 0) {
      this.finishLevel('failed', 'INTEGRITY_OVERLOAD');
      return true;
    }

    this.emitChange();
    return true;
  }

  recordSafeClearance(clearanceKey) {
    if (this.isFinished) {
      return false;
    }
    if (clearanceKey !== undefined) {
      if (this.processedClearanceKeys.has(clearanceKey)) {
        return false;
      }
      this.processedClearanceKeys.add(clearanceKey);
    }
    this.safeClearances += 1;
    this.score += SIMULATION_RULES.SAFE_CLEARANCE_SCORE;
    this.emitChange();
    return true;
  }

  recordGateDelivery(carriageId, calibrationCharge = 1) {
    if (this.isFinished) {
      return { calibrated: false, duplicate: false };
    }
    if (carriageId !== undefined) {
      if (this.processedDeliveryIds.has(carriageId)) {
        return { calibrated: false, duplicate: true };
      }
      this.processedDeliveryIds.add(carriageId);
    }

    this.totalDeliveries += 1;
    const gateCalibrated = this.isCalibrated || calibrationCharge >= 0.65;

    if (gateCalibrated) {
      this.calibratedDeliveries += 1;
      const precisionBonus = this.isExactTarget ? SIMULATION_RULES.EXACT_DELIVERY_BONUS : 0;
      const pointsEarned = SIMULATION_RULES.CALIBRATED_DELIVERY_SCORE + precisionBonus;
      this.score += pointsEarned;

      this.setMira(
        MIRA_EXPRESSIONS.HAPPY,
        this.isExactTarget
          ? `Exact ${this.targetOhms} Ω resonance! ${this.calibratedDeliveries}/${this.targetDeliveries} calibrated (+${pointsEarned}).`
          : `Soundboard calibrated (${this.calibratedDeliveries}/${this.targetDeliveries})! Target is ${this.targetOhms} Ω.`
      );

      if (this.calibratedDeliveries >= this.targetDeliveries) {
        this.finishLevel('complete', 'TARGET_REACHED');
        return { calibrated: true, completed: true, pointsEarned };
      }

      this.emitChange();
      return { calibrated: true, completed: false, pointsEarned };
    }

    this.score += SIMULATION_RULES.UNPERFECT_DELIVERY_SCORE;
    this.setMira(
      MIRA_EXPRESSIONS.ALERT,
      `Missed ${this.targetOhms} Ω window! Tune resistance within ±${this.toleranceOhms} Ω as soundboards pass the gate.`
    );
    this.emitChange();
    return {
      calibrated: false,
      completed: false,
      pointsEarned: SIMULATION_RULES.UNPERFECT_DELIVERY_SCORE
    };
  }

  finishLevel(outcome, reason) {
    if (this.isFinished) {
      return;
    }
    this.isFinished = true;
    this.outcome = outcome;
    this.failureReason = reason;

    let timeBonus = 0;
    let collisionFreeBonus = 0;

    if (outcome === 'complete') {
      timeBonus = Math.ceil(this.timeRemainingSeconds) * SIMULATION_RULES.TIME_BONUS_PER_SECOND;
      collisionFreeBonus =
        this.collisions === 0 ? SIMULATION_RULES.COLLISION_FREE_BONUS : 0;
      this.score += timeBonus + collisionFreeBonus;
      progressionState.recordLevelCompletion(this.levelId, this.score);

      this.setMira(
        MIRA_EXPRESSIONS.HAPPY,
        this.collisions === 0
          ? `Flawless zero-collision calibration at ${this.targetOhms} Ω! Next stage unlocked!`
          : `${this.levelCode} complete! Resonance stabilized at ${this.targetOhms} Ω.`
      );
    } else {
      this.setMira(
        MIRA_EXPRESSIONS.ALERT,
        reason === 'TIME_EXPIRED'
          ? `Time expired! Lock ${this.targetOhms} Ω early and retry.`
          : `Integrity overloaded! Use SPACE Fret Lift & HIGH-FRICTION braking next run.`
      );
    }

    this.timeBonus = timeBonus;
    this.collisionFreeBonus = collisionFreeBonus;
    this.emitChange();
  }

  setMira(expression, message) {
    this.miraExpression = expression;
    this.miraMessage = message;
    eventBus.emit(GAME_EVENTS.MIRA_UPDATED, {
      expression: this.miraExpression,
      message: this.miraMessage
    });
  }

  emitChange() {
    eventBus.emit(GAME_EVENTS.WORKSHOP_STATE_CHANGED, this.getSnapshot());
  }

  getSnapshot() {
    return {
      levelId: this.levelId,
      levelCode: this.levelCode,
      levelName: this.levelName,
      targetOhms: this.targetOhms,
      toleranceOhms: this.toleranceOhms,
      coilResistanceOhms: this.coilResistanceOhms,
      effectiveResistanceOhms: this.effectiveResistanceOhms,
      resistancePercent: this.resistancePercent,
      currentAmps: this.currentAmps,
      roomFrictionState: this.roomFrictionState,
      targetConveyorSpeed: this.targetConveyorSpeed,
      conveyorSpeed: this.conveyorSpeed,
      harmonicMatch: this.harmonicMatch,
      isCalibrated: this.isCalibrated,
      isExactTarget: this.isExactTarget,
      timeRemainingSeconds: this.timeRemainingSeconds,
      integrity: this.integrity,
      score: this.score,
      calibratedDeliveries: this.calibratedDeliveries,
      totalDeliveries: this.totalDeliveries,
      targetDeliveries: this.targetDeliveries,
      collisions: this.collisions,
      safeClearances: this.safeClearances,
      spacingWarning: this.spacingWarning,
      warningMessage: this.warningMessage,
      dampenerActiveMs: this.dampenerActiveMs,
      dampenerCooldownMs: this.dampenerCooldownMs,
      collisionCooldownMs: this.collisionCooldownMs,
      isFinished: this.isFinished,
      outcome: this.outcome,
      failureReason: this.failureReason,
      timeBonus: this.timeBonus ?? 0,
      collisionFreeBonus: this.collisionFreeBonus ?? 0,
      miraExpression: this.miraExpression,
      miraMessage: this.miraMessage
    };
  }
}
