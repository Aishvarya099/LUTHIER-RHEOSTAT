import test from 'node:test';
import assert from 'node:assert/strict';

import { soundManager } from '../src/utils/SoundManager.js';

test('SoundManager toggles and sets mute state cleanly', () => {
  const prevMuted = soundManager.isMuted();
  try {
    assert.equal(soundManager.setMuted(true), true);
    assert.equal(soundManager.isMuted(), true);

    assert.equal(soundManager.toggleMute(), false);
    assert.equal(soundManager.isMuted(), false);

    assert.equal(soundManager.toggleMute(), true);
    assert.equal(soundManager.isMuted(), true);
  } finally {
    soundManager.setMuted(prevMuted);
  }
});

test('SoundManager handles missing window/AudioContext without throwing', () => {
  const prevWindow = globalThis.window;
  const prevCtx = soundManager.ctx;
  const prevMuted = soundManager.isMuted();

  try {
    soundManager.ctx = null;
    soundManager.setMuted(false);
    globalThis.window = undefined;

    assert.equal(soundManager.ensureContext(), null);
    assert.doesNotThrow(() => soundManager.playRheostatAdjust(0, false));
    assert.doesNotThrow(() => soundManager.playCalibrationSuccess());
    assert.doesNotThrow(() => soundManager.playCollision());
    assert.doesNotThrow(() => soundManager.playDampenerPulse());
    assert.doesNotThrow(() => soundManager.playRoomToggle(true));
  } finally {
    globalThis.window = prevWindow;
    soundManager.ctx = prevCtx;
    soundManager.setMuted(prevMuted);
  }
});

test('SoundManager returns null if AudioContext constructor throws', () => {
  const prevWindow = globalThis.window;
  const prevCtx = soundManager.ctx;
  const prevMuted = soundManager.isMuted();

  try {
    soundManager.ctx = null;
    soundManager.setMuted(false);
    globalThis.window = {
      AudioContext: class BrokenAudioContext {
        constructor() {
          throw new Error('audio blocked');
        }
      }
    };

    assert.equal(soundManager.ensureContext(), null);
  } finally {
    globalThis.window = prevWindow;
    soundManager.ctx = prevCtx;
    soundManager.setMuted(prevMuted);
  }
});
