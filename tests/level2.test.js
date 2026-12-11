import test from 'node:test';
import assert from 'node:assert/strict';

import {
  LEVEL_DEFINITIONS,
  ROOM_FRICTION_STATES
} from '../src/config/constants.js';
import { CollisionSystem } from '../src/game/systems/CollisionSystem.js';
import { getRoomPhysicsProfile } from '../src/game/systems/Physics.js';
import { WorkshopState } from '../src/game/state/WorkshopState.js';

test('Level 1 configuration remains completely unchanged', () => {
  const lv1 = LEVEL_DEFINITIONS.find((l) => l.id === 1);
  assert.equal(lv1.targetOhms, 48);
  assert.equal(lv1.toleranceOhms, 2);
  assert.equal(lv1.targetDeliveries, 5);
  assert.equal(lv1.timeLimitSeconds, 120);
  assert.equal(lv1.spawnIntervalMs, 3600);
  assert.equal(lv1.obstacleCount, 2);
  assert.equal(lv1.obstacleSpeed, 1.0);
  assert.equal(lv1.defaultRoomState, ROOM_FRICTION_STATES.ZERO_FRICTION);
});

test('Level 2 has max 2 widely-spaced obstacles and keeps 6 deliveries', () => {
  const lv2 = LEVEL_DEFINITIONS.find((l) => l.id === 2);
  assert.equal(lv2.obstacleCount, 2);
  assert.ok(Array.isArray(lv2.obstacleColumns));
  assert.equal(lv2.obstacleColumns.length, 2);
  assert.ok(
    lv2.obstacleColumns[1] - lv2.obstacleColumns[0] >= 400,
    'Level 2 obstacles should be spaced far apart (>= 400px)'
  );
  assert.equal(lv2.targetDeliveries, 6);
  assert.equal(lv2.timeLimitSeconds, 120);
});

test('Level 2 reduced conveyor speed, exact 82 Ω tuning, F toggle, and SPACE Fret Lift work reliably', () => {
  const lv2 = new WorkshopState(2);
  assert.equal(lv2.coilResistanceOhms, 42);
  assert.equal(lv2.roomFrictionState, ROOM_FRICTION_STATES.HIGH_FRICTION);

  // Easy adjustment to exactly 82 Ω via 4x +10 Ω steps
  for (let i = 0; i < 4; i += 1) {
    lv2.adjustResistance(10);
  }
  assert.equal(lv2.coilResistanceOhms, 82);
  assert.equal(lv2.isCalibrated, true);
  assert.equal(lv2.isExactTarget, true);

  // Step simulation so effectiveResistanceOhms smoothly settles to 82 Ω
  for (let i = 0; i < 60; i += 1) {
    lv2.step(50);
  }
  assert.ok(lv2.targetConveyorSpeed < 50, `Expected reduced speed < 50 u/s, got ${lv2.targetConveyorSpeed}`);

  // 6 deliveries at ~45 u/s over 942px rail with 3.1s spawn interval finishes well within 120s
  const transitSec = 942 / lv2.targetConveyorSpeed;
  const totalTimeFor6 = transitSec + 5 * (lv2.level.spawnIntervalMs / 1000);
  assert.ok(totalTimeFor6 < 60, `6 deliveries should complete well within 120s (est ${totalTimeFor6.toFixed(1)}s)`);

  // HIGH_FRICTION Fret Lift lasts 1.65s (1650ms)
  const profile = getRoomPhysicsProfile(ROOM_FRICTION_STATES.HIGH_FRICTION);
  assert.equal(profile.dampenerDurationMs, 1650);
  assert.equal(lv2.triggerDampener(), true);
  assert.equal(lv2.dampenerActiveMs, 1650);

  // F key room mode toggle works cleanly
  lv2.toggleRoomFrictionState();
  assert.equal(lv2.roomFrictionState, ROOM_FRICTION_STATES.ZERO_FRICTION);
  lv2.toggleRoomFrictionState();
  assert.equal(lv2.roomFrictionState, ROOM_FRICTION_STATES.HIGH_FRICTION);

  // All 6 deliveries complete Level 2
  for (let i = 1; i <= 6; i += 1) {
    lv2.recordGateDelivery(`lv2-deliv-${i}`, 1.0);
  }
  assert.equal(lv2.calibratedDeliveries, 6);
  assert.equal(lv2.isFinished, true);
  assert.equal(lv2.outcome, 'complete');
});

test('Level 2 obstacle warning triggers early and collision detection remains active', () => {
  const colSys = new CollisionSystem();
  const obstacle = { id: 'obs-0', x: 340, y: 480 };
  const approaching = {
    id: 'c-1',
    active: true,
    lane: 0,
    x: 220, // 120px before obstacle (< 135px warning lookahead)
    y: 504,
    vx: 45,
    width: 48,
    height: 28,
    isLifted: false,
    delivered: false,
    spacingWarning: false,
    collisionCooldownMs: 0,
    collidedObstacleIds: new Set(),
    clearedObstacleIds: new Set()
  };

  const warnRes = colSys.evaluate({
    carriages: [approaching],
    obstacles: [obstacle],
    railY: 504,
    roomFrictionState: ROOM_FRICTION_STATES.HIGH_FRICTION
  });
  assert.equal(warnRes.hasWarning, true);
  assert.equal(warnRes.obstacleHits.length, 0);

  // Direct overlap on the rail triggers obstacle collision when not lifted
  approaching.x = 340;
  approaching.y = 504;
  const hitRes = colSys.evaluate({
    carriages: [approaching],
    obstacles: [obstacle],
    railY: 504,
    roomFrictionState: ROOM_FRICTION_STATES.HIGH_FRICTION
  });
  assert.equal(hitRes.obstacleHits.length, 1);
});
