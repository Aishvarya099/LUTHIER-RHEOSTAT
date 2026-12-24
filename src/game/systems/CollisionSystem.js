import {
  CONVEYOR_PHYSICS,
  ROOM_FRICTION_STATES,
  SIMULATION_RULES
} from '../../config/constants.js';

const DEFAULT_CARRIAGE_HALF_W = 24;
const DEFAULT_CARRIAGE_HALF_H = 14;
const OBSTACLE_HALF_W = 14;
const OBSTACLE_HALF_H = 14;
const OBSTACLE_ACTIVE_Y_THRESHOLD = 466;
const OBSTACLE_WARNING_Y_MARGIN = 20;
const OBSTACLE_WARNING_LOOKAHEAD = 135;
const OBSTACLE_CLEARANCE_OFFSET = 18;
const CARRIAGE_LIFT_CLEARANCE_OFFSET = 18;

/**
 * Pure zero-allocation AABB overlap check using center coordinates and half-extents.
 */
export function aabbOverlaps(ax, ay, aHalfW, aHalfH, bx, by, bHalfW, bHalfH) {
  return (
    ax - aHalfW < bx + bHalfW &&
    ax + aHalfW > bx - bHalfW &&
    ay - aHalfH < by + bHalfH &&
    ay + aHalfH > by - bHalfH
  );
}

/**
 * Calculates required safe edge-to-edge spacing between two objects in the same lane,
 * accounting for relative closing speed and room friction conditions.
 */
export function computeSafeSpacing(trailing, leading, roomFrictionState) {
  const trailingVx = Number.isFinite(trailing.vx) ? trailing.vx : 0;
  const leadingVx = Number.isFinite(leading.vx) ? leading.vx : 0;
  const closingSpeed = Math.max(0, trailingVx - leadingVx);
  const isZeroFriction = roomFrictionState === ROOM_FRICTION_STATES.ZERO_FRICTION;

  const frictionFactor = isZeroFriction ? 1.45 : 0.85;
  const massFactor = trailing.mass > 1 ? 1 + (trailing.mass - 1) * 0.35 : 1;
  const dynamicBuffer = closingSpeed * 0.38 * frictionFactor * massFactor;

  return CONVEYOR_PHYSICS.MIN_SAFE_SPACING + dynamicBuffer;
}

function makePairKey(idA, idB) {
  return idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`;
}

/**
 * Stateful, zero-allocation-per-frame AABB collision & spacing warning system
 * for conveyor carriages and string-tension obstacles.
 */
export class CollisionSystem {
  constructor() {
    this.activeObjectPairs = new Set();
    this.result = {
      obstacleHits: [],
      obstacleClearances: [],
      objectHits: [],
      warnings: [],
      hasWarning: false,
      warningMessage: ''
    };
  }

  reset() {
    this.activeObjectPairs.clear();
    this.result.obstacleHits.length = 0;
    this.result.obstacleClearances.length = 0;
    this.result.objectHits.length = 0;
    this.result.warnings.length = 0;
    this.result.hasWarning = false;
    this.result.warningMessage = '';
  }

  /**
   * Evaluates all same-lane object-to-object spacing/AABB collisions and
   * carriage-to-obstacle AABB collisions without allocating per-frame arrays.
   */
  evaluate({
    carriages,
    obstacles = [],
    railY,
    roomFrictionState = ROOM_FRICTION_STATES.ZERO_FRICTION,
    globalCollisionCooldownMs = 0
  }) {
    const res = this.result;
    res.obstacleHits.length = 0;
    res.obstacleClearances.length = 0;
    res.objectHits.length = 0;
    res.warnings.length = 0;
    res.hasWarning = false;
    res.warningMessage = '';

    let triggeredCooldown = globalCollisionCooldownMs > 0;
    const list = Array.isArray(carriages) ? carriages : [];
    const count = list.length;

    // Reset per-frame warning flags on active carriages
    for (let i = 0; i < count; i += 1) {
      list[i].spacingWarning = false;
    }

    // 1. Same-lane carriage-to-carriage spacing & AABB collision detection
    for (let i = 0; i < count; i += 1) {
      const a = list[i];
      if (!a.active || a.delivered) {
        continue;
      }
      const aHalfW = a.width ? a.width * 0.5 : DEFAULT_CARRIAGE_HALF_W;
      const aHalfH = a.height ? a.height * 0.5 : DEFAULT_CARRIAGE_HALF_H;
      const aLane = a.lane ?? 0;

      for (let j = i + 1; j < count; j += 1) {
        const b = list[j];
        if (!b.active || b.delivered) {
          continue;
        }
        const bLane = b.lane ?? 0;
        if (aLane !== bLane) {
          continue;
        }

        const bHalfW = b.width ? b.width * 0.5 : DEFAULT_CARRIAGE_HALF_W;
        const bHalfH = b.height ? b.height * 0.5 : DEFAULT_CARRIAGE_HALF_H;
        const pairKey = makePairKey(a.id, b.id);

        // Determine trailing vs leading along conveyor (+X) direction
        const trailing = a.x <= b.x ? a : b;
        const leading = a.x <= b.x ? b : a;
        const trailingHalfW = trailing === a ? aHalfW : bHalfW;
        const leadingHalfW = leading === a ? aHalfW : bHalfW;

        const edgeGap =
          leading.x - leadingHalfW - (trailing.x + trailingHalfW);
        const safeSpacing = computeSafeSpacing(trailing, leading, roomFrictionState);
        const warningThreshold = safeSpacing + CONVEYOR_PHYSICS.WARNING_BUFFER;

        const overlaps = aabbOverlaps(
          a.x,
          a.y,
          aHalfW,
          aHalfH,
          b.x,
          b.y,
          bHalfW,
          bHalfH
        );

        if (overlaps) {
          trailing.spacingWarning = true;
          leading.spacingWarning = true;

          // Prevent repeated collision counting for the same continuous overlap
          if (!this.activeObjectPairs.has(pairKey)) {
            this.activeObjectPairs.add(pairKey);
            res.objectHits.push({ trailing, leading, pairKey });
          }

          // Gently prevent tunneling while preserving physical feel
          if (trailing.vx > leading.vx) {
            const avgVx = (trailing.vx + leading.vx) * 0.5;
            trailing.vx = Math.min(trailing.vx, avgVx);
            leading.vx = Math.max(leading.vx, avgVx);
          }
        } else {
          // Clear collision state once objects separate
          if (this.activeObjectPairs.has(pairKey)) {
            this.activeObjectPairs.delete(pairKey);
          }

          // Check dangerous spacing warning before collision occurs
          const sameElevation = Math.abs(a.y - b.y) < aHalfH + bHalfH;
          if (sameElevation && edgeGap >= 0 && edgeGap < warningThreshold) {
            const isClosing = (trailing.vx ?? 0) > (leading.vx ?? 0) + 1;
            if (isClosing || edgeGap < safeSpacing) {
              trailing.spacingWarning = true;
              leading.spacingWarning = true;
              res.warnings.push({
                trailing,
                leading,
                edgeGap,
                safeSpacing
              });
              if (!res.hasWarning) {
                res.hasWarning = true;
                res.warningMessage =
                  'DANGEROUS SPACING: Objects closing in lane! Adjust Rheostat or Friction [F].';
              }
            }
          }
        }
      }
    }

    // 2. Carriage-to-obstacle AABB collision & safe clearance detection
    for (let i = 0; i < count; i += 1) {
      const carriage = list[i];
      if (!carriage.active) {
        continue;
      }

      const halfW = carriage.width ? carriage.width * 0.5 : DEFAULT_CARRIAGE_HALF_W;
      const halfH = carriage.height ? carriage.height * 0.5 : DEFAULT_CARRIAGE_HALF_H;

      for (let k = 0; k < obstacles.length; k += 1) {
        const obstacle = obstacles[k];
        const obsX = obstacle.x;
        const obsY = obstacle.y;

        // Track safe passage once carriage trailing edge clears the obstacle column
        if (
          !carriage.clearedObstacleIds.has(obstacle.id) &&
          carriage.x - halfW > obsX + OBSTACLE_CLEARANCE_OFFSET
        ) {
          carriage.clearedObstacleIds.add(obstacle.id);
          if (!carriage.collidedObstacleIds.has(obstacle.id)) {
            res.obstacleClearances.push({ carriage, obstacle });
          }
        }

        // Pre-collision spacing warning for approaching active tension obstacle
        if (
          !carriage.isLifted &&
          carriage.y >= railY - CARRIAGE_LIFT_CLEARANCE_OFFSET &&
          obsY >= OBSTACLE_ACTIVE_Y_THRESHOLD - OBSTACLE_WARNING_Y_MARGIN &&
          obsX > carriage.x &&
          obsX - carriage.x < OBSTACLE_WARNING_LOOKAHEAD
        ) {
          carriage.spacingWarning = true;
          if (!res.hasWarning) {
            res.hasWarning = true;
            res.warningMessage =
              'TENSION GATE AHEAD: Press SPACE (Fret Lift) to clear obstacle!';
          }
        }

        if (
          triggeredCooldown ||
          (carriage.collisionCooldownMs ?? 0) > 0 ||
          carriage.collidedObstacleIds.has(obstacle.id)
        ) {
          continue;
        }

        // Immediate Fret-Lift immunity while dampener is active or carriage is elevated
        if (carriage.isLifted || carriage.y < railY - CARRIAGE_LIFT_CLEARANCE_OFFSET) {
          continue;
        }

        // Ignore obstacles retracted safely above the conveyor lane
        if (obsY < OBSTACLE_ACTIVE_Y_THRESHOLD) {
          continue;
        }

        if (
          aabbOverlaps(
            carriage.x,
            carriage.y,
            halfW,
            halfH,
            obsX,
            obsY,
            OBSTACLE_HALF_W,
            OBSTACLE_HALF_H
          )
        ) {
          carriage.collidedObstacleIds.add(obstacle.id);
          carriage.collisionCooldownMs = SIMULATION_RULES.COLLISION_COOLDOWN_MS;
          triggeredCooldown = true;
          res.obstacleHits.push({ carriage, obstacle });
        }
      }
    }

    return res;
  }
}

/**
 * Backwards-compatible pure helper for obstacle collision checks.
 */
export function checkCarriageObstacleCollisions({
  carriages,
  obstacles,
  railY,
  globalCollisionCooldownMs = 0
}) {
  const system = new CollisionSystem();
  const res = system.evaluate({
    carriages,
    obstacles,
    railY,
    globalCollisionCooldownMs
  });
  return {
    hits: res.obstacleHits,
    clearances: res.obstacleClearances
  };
}
