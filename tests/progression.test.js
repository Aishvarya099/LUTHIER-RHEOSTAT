import test from 'node:test';
import assert from 'node:assert/strict';

import { ProgressionState, progressionState } from '../src/game/state/ProgressionState.js';
import { WorkshopState } from '../src/game/state/WorkshopState.js';

function createMockLocalStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    }
  };
}

test('Level 2 remains locked before Level 1 completion', () => {
  const prevWindow = globalThis.window;
  globalThis.window = { localStorage: createMockLocalStorage() };

  try {
    const prog = new ProgressionState();
    assert.equal(prog.isLevelUnlocked(1), true);
    assert.equal(prog.isLevelCompleted(1), false);
    assert.equal(prog.isLevelUnlocked(2), false);
  } finally {
    globalThis.window = prevWindow;
  }
});

test('Level 1 completion unlocks Level 2 via WorkshopState and ProgressionState', () => {
  const prevWindow = globalThis.window;
  globalThis.window = { localStorage: createMockLocalStorage() };
  progressionState.resetProgress();

  try {
    assert.equal(progressionState.isLevelUnlocked(2), false);

    const lv1 = new WorkshopState(1);
    lv1.setResistance(48);
    for (let i = 1; i <= 5; i += 1) {
      lv1.recordGateDelivery(`prog-c-${i}`, 1.0);
    }

    assert.equal(lv1.isFinished, true);
    assert.equal(lv1.outcome, 'complete');
    assert.equal(progressionState.isLevelCompleted(1), true);
    assert.equal(progressionState.isLevelUnlocked(2), true);
    assert.ok(progressionState.getBestScore(1) > 0);
  } finally {
    progressionState.resetProgress();
    globalThis.window = prevWindow;
  }
});

test('Progress is saved and restored after refreshing the browser', () => {
  const prevWindow = globalThis.window;
  const mockStorage = createMockLocalStorage();
  globalThis.window = { localStorage: mockStorage };

  try {
    // Session 1: complete Level 1 with score 1750
    const session1 = new ProgressionState();
    session1.recordLevelCompletion(1, 1750);
    assert.equal(session1.isLevelCompleted(1), true);
    assert.equal(session1.isLevelUnlocked(2), true);
    assert.equal(session1.getBestScore(1), 1750);

    // Simulated browser refresh: new ProgressionState instance reads from localStorage
    const session2 = new ProgressionState();
    assert.equal(session2.isLevelCompleted(1), true);
    assert.equal(session2.isLevelUnlocked(2), true);
    assert.equal(session2.getBestScore(1), 1750);
  } finally {
    globalThis.window = prevWindow;
  }
});

test('Desynced saved state with Level 1 cleared but highestUnlockedLevel=1 reconciles and unlocks Level 2', () => {
  const prevWindow = globalThis.window;
  const mockStorage = createMockLocalStorage({
    g1605_luthier_rheostat_progress_v1: JSON.stringify({
      highestUnlockedLevel: 1,
      completedLevels: [1],
      bestScores: { 1: 1500 }
    })
  });
  globalThis.window = { localStorage: mockStorage };

  try {
    const restored = new ProgressionState();
    assert.equal(restored.isLevelCompleted(1), true);
    assert.equal(restored.isLevelUnlocked(2), true);
    assert.equal(restored.getBestScore(1), 1500);
  } finally {
    globalThis.window = prevWindow;
  }
});

test('Sanitizes invalid bestScores entries and validates score inputs', () => {
  const prevWindow = globalThis.window;
  const mockStorage = createMockLocalStorage({
    g1605_luthier_rheostat_progress_v1: JSON.stringify({
      highestUnlockedLevel: 2,
      completedLevels: [1],
      bestScores: { 1: 1200, 2: -50, bad: 900, 3: 'NaN' }
    })
  });
  globalThis.window = { localStorage: mockStorage };

  try {
    const restored = new ProgressionState();
    assert.equal(restored.getBestScore(1), 1200);
    assert.equal(restored.getBestScore(2), 0);
    assert.equal(restored.getBestScore(3), 0);
    assert.equal(restored.getCompletedCount(), 1);

    restored.recordLevelCompletion(2, Number.NaN);
    assert.equal(restored.isLevelCompleted(2), true);
    assert.equal(restored.getBestScore(2), 0);
    assert.equal(restored.getCompletedCount(), 2);

    restored.resetProgress();
    assert.equal(restored.getCompletedCount(), 0);
    assert.equal(restored.getBestScore(1), 0);
    assert.equal(restored.isLevelUnlocked(2), false);
  } finally {
    globalThis.window = prevWindow;
  }
});
