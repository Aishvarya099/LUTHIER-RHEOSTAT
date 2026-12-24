import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CARRIAGE_WEIGHT_PROFILES,
  RHEOSTAT_LIMITS,
  ROOM_FRICTION_STATES
} from '../src/config/constants.js';
import {
  clampDeltaSeconds,
  computeMotorSpeed,
  computeWorkshopTelemetry,
  getResistancePercent,
  stepConveyorObject,
  stepConveyorSpeed,
  stepRheostatResistance
} from '../src/game/systems/Physics.js';
import {
  aabbOverlaps,
  CollisionSystem,
  computeSafeSpacing
} from '../src/game/systems/CollisionSystem.js';
import { WorkshopState } from '../src/game/state/WorkshopState.js';

function createCarriage(overrides = {}) {
  const profile = CARRIAGE_WEIGHT_PROFILES[1]; // STANDARD
  return {
    id: 'c-1',
    active: true,
    lane: 0,
    x: 100,
    y: 504,
    vx: 150,
    mass: profile.mass,
    dragFactor: profile.dragFactor,
    momentumFactor: profile.momentumFactor,
    width: profile.width,
    height: profile.height,
    spacingWarning: false,
    isLifted: false,
    collidedObstacleIds: new Set(),
    clearedObstacleIds: new Set(),
    ...overrides
  };
}

test('1. Minimum resistance (0%) produces maximum motor speed', () => {
  assert.equal(RHEOSTAT_LIMITS.MIN_OHMS, 0);
  assert.equal(getResistancePercent(0), 0);

  const speedAt0ZeroFriction = computeMotorSpeed(0, ROOM_FRICTION_STATES.ZERO_FRICTION);
  const speedAt50ZeroFriction = computeMotorSpeed(50, ROOM_FRICTION_STATES.ZERO_FRICTION);
  const speedAt0HighFriction = computeMotorSpeed(0, ROOM_FRICTION_STATES.HIGH_FRICTION);

  assert.ok(
    speedAt0ZeroFriction > speedAt50ZeroFriction,
    `Expected speed at 0 Ω (${speedAt0ZeroFriction}) > speed at 50 Ω (${speedAt50ZeroFriction})`
  );
  assert.ok(
    speedAt0ZeroFriction > speedAt0HighFriction,
    'ZERO_FRICTION should yield higher speed than HIGH_FRICTION at 0 Ω'
  );

  const telemetry = computeWorkshopTelemetry({
    coilResistanceOhms: 0,
    roomFrictionState: ROOM_FRICTION_STATES.ZERO_FRICTION,
    targetOhms: 48,
    toleranceOhms: 2
  });
  assert.equal(telemetry.resistancePercent, 0);
  assert.ok(Number.isFinite(telemetry.currentAmps));
  assert.equal(telemetry.targetConveyorSpeed, speedAt0ZeroFriction);
});

test('2. Maximum resistance (100%) produces minimum motor speed', () => {
  assert.equal(RHEOSTAT_LIMITS.MAX_OHMS, 100);
  assert.equal(getResistancePercent(100), 100);

  const speedAt100Zero = computeMotorSpeed(100, ROOM_FRICTION_STATES.ZERO_FRICTION);
  const speedAt50Zero = computeMotorSpeed(50, ROOM_FRICTION_STATES.ZERO_FRICTION);
  const speedAt100High = computeMotorSpeed(100, ROOM_FRICTION_STATES.HIGH_FRICTION);

  assert.ok(speedAt100Zero > 0, 'Minimum motor speed should remain positive');
  assert.ok(
    speedAt100Zero < speedAt50Zero,
    `Expected speed at 100 Ω (${speedAt100Zero}) < speed at 50 Ω (${speedAt50Zero})`
  );
  assert.ok(speedAt100High < speedAt100Zero);

  const telemetry = computeWorkshopTelemetry({
    coilResistanceOhms: 100,
    roomFrictionState: ROOM_FRICTION_STATES.HIGH_FRICTION,
    targetOhms: 48,
    toleranceOhms: 2
  });
  assert.equal(telemetry.resistancePercent, 100);
  assert.equal(telemetry.targetConveyorSpeed, speedAt100High);
});

test('3. Sudden resistance changes smoothly interpolate without sudden jumps', () => {
  const state = new WorkshopState(1);
  state.setResistance(0);

  // Run several small steps to reach max speed
  for (let i = 0; i < 60; i += 1) {
    state.step(16.67);
  }
  const initialSpeed = state.conveyorSpeed;

  // Sudden jump from 0 -> 100 Ω
  state.setResistance(100);
  state.step(16.67); // single 16.67ms frame

  // Resistance & speed should move smoothly, not snap instantaneously to 100 Ω speed
  assert.ok(state.effectiveResistanceOhms > 0 && state.effectiveResistanceOhms < 50);
  assert.ok(
    state.conveyorSpeed < initialSpeed && state.conveyorSpeed > state.targetConveyorSpeed,
    `Expected smooth deceleration from ${initialSpeed}, got ${state.conveyorSpeed} (target ${state.targetConveyorSpeed})`
  );

  // Delta time clamping prevents huge position jumps on a 2-second frame spike
  const clampedDt = clampDeltaSeconds(2.0);
  assert.ok(clampedDt <= 0.05);

  const heavy = createCarriage({
    id: 'heavy',
    mass: CARRIAGE_WEIGHT_PROFILES[2].mass,
    dragFactor: CARRIAGE_WEIGHT_PROFILES[2].dragFactor,
    momentumFactor: CARRIAGE_WEIGHT_PROFILES[2].momentumFactor,
    vx: 250,
    x: 100
  });
  const light = createCarriage({
    id: 'light',
    mass: CARRIAGE_WEIGHT_PROFILES[0].mass,
    dragFactor: CARRIAGE_WEIGHT_PROFILES[0].dragFactor,
    momentumFactor: CARRIAGE_WEIGHT_PROFILES[0].momentumFactor,
    vx: 250,
    x: 100
  });

  // In ZERO_FRICTION when belt slows to 80, heavy retains more momentum than light
  stepConveyorObject(heavy, 80, ROOM_FRICTION_STATES.ZERO_FRICTION, 0.05);
  stepConveyorObject(light, 80, ROOM_FRICTION_STATES.ZERO_FRICTION, 0.05);
  assert.ok(heavy.vx > light.vx, 'Heavy object should retain more momentum in ZERO_FRICTION');

  // In HIGH_FRICTION, velocity damps much faster toward beltSpeed
  const highFrictionObj = createCarriage({ vx: 250, x: 100 });
  const zeroFrictionObj = createCarriage({ vx: 250, x: 100 });
  stepConveyorObject(highFrictionObj, 80, ROOM_FRICTION_STATES.HIGH_FRICTION, 0.05);
  stepConveyorObject(zeroFrictionObj, 80, ROOM_FRICTION_STATES.ZERO_FRICTION, 0.05);
  assert.ok(
    highFrictionObj.vx < zeroFrictionObj.vx,
    'HIGH_FRICTION should damp momentum faster than ZERO_FRICTION'
  );
});

test('4. Two approaching objects trigger safe spacing warning before collision', () => {
  const colSys = new CollisionSystem();
  const trailing = createCarriage({ id: 'c-trail', x: 200, vx: 210 });
  const leading = createCarriage({ id: 'c-lead', x: 295, vx: 110 });

  const safeSpacing = computeSafeSpacing(
    trailing,
    leading,
    ROOM_FRICTION_STATES.ZERO_FRICTION
  );
  assert.ok(safeSpacing > 48);

  // Edge gap is (295 - 24) - (200 + 24) = 47 px, which is < safeSpacing but not overlapping
  assert.equal(aabbOverlaps(trailing.x, trailing.y, 24, 14, leading.x, leading.y, 24, 14), false);

  const res = colSys.evaluate({
    carriages: [trailing, leading],
    obstacles: [],
    railY: 504,
    roomFrictionState: ROOM_FRICTION_STATES.ZERO_FRICTION
  });

  assert.equal(res.objectHits.length, 0, 'Should not report collision before overlap');
  assert.equal(res.hasWarning, true, 'Should trigger amber spacing warning before collision');
  assert.ok(res.warnings.length >= 1);
  assert.equal(trailing.spacingWarning, true);
  assert.equal(leading.spacingWarning, true);
});

test('5. Collision detection counts once per overlap and resets cleanly upon separation', () => {
  const colSys = new CollisionSystem();
  const trailing = createCarriage({ id: 'c-1', x: 300, vx: 180 });
  const leading = createCarriage({ id: 'c-2', x: 320, vx: 140 });

  // Frame 1: AABB overlap -> 1 collision recorded
  const frame1 = colSys.evaluate({
    carriages: [trailing, leading],
    obstacles: [],
    railY: 504
  });
  assert.equal(frame1.objectHits.length, 1);

  // Frame 2: Still overlapping -> 0 additional collisions counted
  const frame2 = colSys.evaluate({
    carriages: [trailing, leading],
    obstacles: [],
    railY: 504
  });
  assert.equal(frame2.objectHits.length, 0, 'Must not repeat-count the same collision event');

  // Frame 3: Objects separate -> collision state resets
  leading.x = 450;
  const frame3 = colSys.evaluate({
    carriages: [trailing, leading],
    obstacles: [],
    railY: 504
  });
  assert.equal(frame3.objectHits.length, 0);

  // Frame 4: If they collide again later, it is detected as a new collision
  leading.x = 315;
  const frame4 = colSys.evaluate({
    carriages: [trailing, leading],
    obstacles: [],
    railY: 504
  });
  assert.equal(frame4.objectHits.length, 1, 'Collision state should reset after separation');
});

test('6. Safe delivery calibrates soundboards and completes Level 1 cleanly', () => {
  const state = new WorkshopState(1);
  assert.equal(state.levelId, 1);
  assert.equal(state.targetOhms, 48);
  assert.equal(state.targetDeliveries, 5);

  // Tune to Level 1 target resistance (48 Ω)
  state.setResistance(48);
  assert.equal(state.isCalibrated, true);
  assert.equal(state.isExactTarget, true);

  // Duplicate delivery for same carriage ID is ignored
  const first = state.recordGateDelivery('carriage-1', 1.0);
  const dup = state.recordGateDelivery('carriage-1', 1.0);
  assert.equal(first.calibrated, true);
  assert.equal(dup.duplicate, true);
  assert.equal(state.calibratedDeliveries, 1);

  // Deliver remaining 4 soundboards safely to complete Level 1
  for (let i = 2; i <= 5; i += 1) {
    state.recordGateDelivery(`carriage-${i}`, 1.0);
  }

  assert.equal(state.calibratedDeliveries, 5);
  assert.equal(state.isFinished, true);
  assert.equal(state.outcome, 'complete');
  assert.equal(state.collisions, 0);
  assert.ok(state.collisionFreeBonus > 0);
});

test('7. Intermediate resistance monotonically decreases conveyor speed', () => {
  const resistances = [0, 25, 48, 75, 100];
  const zeroFrictionSpeeds = resistances.map((r) =>
    computeMotorSpeed(r, ROOM_FRICTION_STATES.ZERO_FRICTION)
  );
  const highFrictionSpeeds = resistances.map((r) =>
    computeMotorSpeed(r, ROOM_FRICTION_STATES.HIGH_FRICTION)
  );

  for (let i = 1; i < resistances.length; i += 1) {
    assert.ok(
      zeroFrictionSpeeds[i] < zeroFrictionSpeeds[i - 1],
      `ZERO_FRICTION speed at ${resistances[i]} Ω should be < ${resistances[i - 1]} Ω`
    );
    assert.ok(
      highFrictionSpeeds[i] < highFrictionSpeeds[i - 1],
      `HIGH_FRICTION speed at ${resistances[i]} Ω should be < ${resistances[i - 1]} Ω`
    );
  }
});

test('8. Conveyor speed and object movement remain consistent across frame rates', () => {
  // Simulate 1 second at 60 FPS vs 30 FPS
  const state60 = new WorkshopState(1);
  const state30 = new WorkshopState(1);
  state60.setResistance(48);
  state30.setResistance(48);

  const obj60 = createCarriage({ id: 'obj60', x: 112, vx: state60.conveyorSpeed });
  const obj30 = createCarriage({ id: 'obj30', x: 112, vx: state30.conveyorSpeed });

  for (let i = 0; i < 60; i += 1) {
    state60.step(1000 / 60);
    stepConveyorObject(obj60, state60.conveyorSpeed, state60.roomFrictionState, 1 / 60);
  }
  for (let i = 0; i < 30; i += 1) {
    state30.step(1000 / 30);
    stepConveyorObject(obj30, state30.conveyorSpeed, state30.roomFrictionState, 1 / 30);
  }

  assert.ok(
    Math.abs(state60.conveyorSpeed - state30.conveyorSpeed) < 1.5,
    `Conveyor speed should be frame-rate consistent (${state60.conveyorSpeed} vs ${state30.conveyorSpeed})`
  );
  assert.ok(
    Math.abs(obj60.x - obj30.x) < 3.0,
    `Object displacement should be frame-rate consistent (${obj60.x} vs ${obj30.x})`
  );
});

test('9. Steady slow spacing and delivered carriages do not trigger false warnings or collisions', () => {
  const colSys = new CollisionSystem();
  // At 100 Ω HIGH_FRICTION (32.5 u/s) with 3.6s spawn interval, carriages are 117px apart (edge gap ~69px)
  const minSpeed = computeMotorSpeed(100, ROOM_FRICTION_STATES.HIGH_FRICTION);
  const trailing = createCarriage({ id: 'c-slow-1', x: 200, vx: minSpeed });
  const leading = createCarriage({ id: 'c-slow-2', x: 200 + minSpeed * 3.6, vx: minSpeed });

  const slowRes = colSys.evaluate({
    carriages: [trailing, leading],
    obstacles: [],
    railY: 504,
    roomFrictionState: ROOM_FRICTION_STATES.HIGH_FRICTION
  });
  assert.equal(slowRes.hasWarning, false, 'Steady max-resistance spacing should not false-warn');
  assert.equal(slowRes.objectHits.length, 0);

  // Delivered carriage in exit chute overlapping a newly arrived carriage should not false-collide
  const deliveredLead = createCarriage({ id: 'c-deliv', x: 1080, vx: 150, delivered: true });
  const activeTrail = createCarriage({ id: 'c-active', x: 1070, vx: 180, delivered: false });
  const delivRes = colSys.evaluate({
    carriages: [activeTrail, deliveredLead],
    obstacles: [],
    railY: 504
  });
  assert.equal(delivRes.objectHits.length, 0, 'Delivered carriage must not trigger post-gate collision');
});

test('10. Level 1 win and lose conditions (TIME_EXPIRED and INTEGRITY_OVERLOAD)', () => {
  // Lose by time expiration
  const timeLose = new WorkshopState(1);
  timeLose.step(120000);
  assert.equal(timeLose.isFinished, true);
  assert.equal(timeLose.outcome, 'failed');
  assert.equal(timeLose.failureReason, 'TIME_EXPIRED');

  // Lose by integrity overload (5 collisions * 20 damage = 100)
  const integrityLose = new WorkshopState(1);
  for (let i = 0; i < 5; i += 1) {
    integrityLose.collisionCooldownMs = 0;
    integrityLose.recordCollision();
  }
  assert.equal(integrityLose.integrity, 0);
  assert.equal(integrityLose.isFinished, true);
  assert.equal(integrityLose.outcome, 'failed');
  assert.equal(integrityLose.failureReason, 'INTEGRITY_OVERLOAD');
});

test('11. Level 2 remains unaffected and completes cleanly', () => {
  const lv2 = new WorkshopState(2);
  assert.equal(lv2.levelId, 2);
  assert.equal(lv2.targetOhms, 82);
  assert.equal(lv2.targetDeliveries, 6);
  assert.equal(lv2.roomFrictionState, ROOM_FRICTION_STATES.HIGH_FRICTION);

  lv2.setResistance(82);
  assert.equal(lv2.isCalibrated, true);
  assert.equal(lv2.isExactTarget, true);

  for (let i = 1; i <= 6; i += 1) {
    lv2.recordGateDelivery(`lv2-c-${i}`, 1.0);
  }
  assert.equal(lv2.isFinished, true);
  assert.equal(lv2.outcome, 'complete');
});

test('12. Invalid physics, step, and collision inputs are handled safely', () => {
  assert.equal(
    computeMotorSpeed(50, ROOM_FRICTION_STATES.ZERO_FRICTION, -2),
    computeMotorSpeed(50, ROOM_FRICTION_STATES.ZERO_FRICTION, 1)
  );
  assert.equal(
    stepConveyorSpeed(Number.NaN, 100, ROOM_FRICTION_STATES.ZERO_FRICTION, 0),
    0
  );
  assert.doesNotThrow(() =>
    stepConveyorObject(null, 100, ROOM_FRICTION_STATES.ZERO_FRICTION, 0.016)
  );

  const state = new WorkshopState(1);
  const initialTime = state.timeRemainingSeconds;
  state.step(-5000);
  state.step(Number.NaN);
  assert.equal(state.timeRemainingSeconds, initialTime);

  state.setResistance(48);
  assert.match(state.miraMessage, /Exact 48/);
  state.recordGateDelivery('snap-1', 1.0);
  const snapshot = state.getSnapshot();
  assert.equal(snapshot.totalDeliveries, 1);
  assert.equal(snapshot.timeBonus, 0);
  assert.equal(snapshot.collisionFreeBonus, 0);

  const colSys = new CollisionSystem();
  const emptyRes = colSys.evaluate({ carriages: null, obstacles: [], railY: 504 });
  assert.equal(emptyRes.objectHits.length, 0);
  assert.equal(emptyRes.obstacleHits.length, 0);
  assert.equal(emptyRes.hasWarning, false);
});
