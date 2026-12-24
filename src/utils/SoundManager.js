import { RHEOSTAT_LIMITS } from '../config/constants.js';

/**
 * Procedural Web Audio synthesizer for G1605: LUTHIER RHEOSTAT.
 * Generates zero-latency sound effects for rheostat adjustments, calibration,
 * collisions, dampener lifts, room transitions, and level outcomes.
 */
class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastTickAt = 0;
  }

  ensureContext() {
    if (this.muted) {
      return null;
    }
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        try {
          this.ctx = new AudioCtx();
        } catch {
          return null;
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    this.ensureContext();
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    return this.muted;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (!this.muted) {
      this.ensureContext();
    }
    return this.muted;
  }

  isMuted() {
    return this.muted;
  }

  playTone({
    freq = 440,
    endFreq = freq,
    duration = 0.12,
    type = 'sine',
    gain = 0.12,
    delay = 0
  }) {
    const ctx = this.ensureContext();
    if (!ctx) {
      return;
    }

    const startTime = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), startTime + duration);
    }

    amp.gain.setValueAtTime(0.0001, startTime);
    amp.gain.linearRampToValueAtTime(gain, startTime + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  playRheostatAdjust(ohms, isOnTarget = false) {
    const now =
      typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastTickAt < 38) {
      return;
    }
    this.lastTickAt = now;

    const span = RHEOSTAT_LIMITS.MAX_OHMS - RHEOSTAT_LIMITS.MIN_OHMS;
    const raw = span > 0 ? (ohms - RHEOSTAT_LIMITS.MIN_OHMS) / span : 0;
    const normalized = Math.max(0, Math.min(1, raw));
    const freq = 260 + normalized * 420;
    this.playTone({
      freq,
      endFreq: freq * (isOnTarget ? 1.08 : 0.96),
      duration: 0.055,
      type: 'triangle',
      gain: isOnTarget ? 0.11 : 0.07
    });
  }

  playCalibrationSuccess() {
    this.playTone({ freq: 523.25, duration: 0.11, type: 'triangle', gain: 0.12, delay: 0 });
    this.playTone({ freq: 659.25, duration: 0.12, type: 'triangle', gain: 0.12, delay: 0.06 });
    this.playTone({ freq: 783.99, duration: 0.18, type: 'sine', gain: 0.14, delay: 0.12 });
    this.playTone({ freq: 1046.5, duration: 0.24, type: 'sine', gain: 0.1, delay: 0.18 });
  }

  playCalibrationLock() {
    this.playTone({ freq: 587.33, duration: 0.09, type: 'sine', gain: 0.1, delay: 0 });
    this.playTone({ freq: 880, duration: 0.16, type: 'sine', gain: 0.11, delay: 0.07 });
  }

  playCollision() {
    this.playTone({
      freq: 170,
      endFreq: 55,
      duration: 0.25,
      type: 'sawtooth',
      gain: 0.16,
      delay: 0
    });
    this.playTone({
      freq: 122,
      endFreq: 48,
      duration: 0.22,
      type: 'square',
      gain: 0.1,
      delay: 0.03
    });
  }

  playDampenerPulse() {
    this.playTone({
      freq: 330,
      endFreq: 740,
      duration: 0.16,
      type: 'sine',
      gain: 0.11
    });
  }

  playRoomToggle(isHighFriction) {
    this.playTone({
      freq: isHighFriction ? 420 : 280,
      endFreq: isHighFriction ? 220 : 540,
      duration: 0.14,
      type: 'triangle',
      gain: 0.1
    });
  }

  playLevelComplete() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, idx) => {
      this.playTone({
        freq,
        duration: idx === notes.length - 1 ? 0.36 : 0.14,
        type: 'triangle',
        gain: 0.13,
        delay: idx * 0.08
      });
    });
  }

  playLevelFail() {
    const notes = [392.0, 349.23, 293.66, 220.0];
    notes.forEach((freq, idx) => {
      this.playTone({
        freq,
        duration: 0.22,
        type: 'sawtooth',
        gain: 0.1,
        delay: idx * 0.11
      });
    });
  }
}

export const soundManager = new SoundManager();
