import {
  GAME_DIMENSIONS,
  GAME_EVENTS,
  LEVEL_DEFINITIONS,
  RHEOSTAT_LIMITS,
  ROOM_FRICTION_STATES,
  SIMULATION_RULES
} from '../../config/constants.js';
import { PALETTE_HEX, PALETTE_NUM } from '../../config/palette.js';
import { progressionState } from '../../game/state/ProgressionState.js';
import { eventBus } from '../../utils/eventBus.js';
import { soundManager } from '../../utils/SoundManager.js';

/**
 * WorkshopHud renders the top telemetry bar (timer, score, integrity, level info,
 * room mode, audio/restart/title buttons) and bottom calibration control deck.
 */
export class WorkshopHud {
  constructor(scene, initialSnapshot, { onReturnToTitle, onRestartLevel }) {
    this.scene = scene;
    this.onReturnToTitle = onReturnToTitle;
    this.onRestartLevel = onRestartLevel;
    this.elements = [];
    this.levelButtons = new Map();
    this.stepButtons = [];

    this.buildTopBar();
    this.buildTelemetryDeck();
    this.buildControlPanel();
    this.update(initialSnapshot);

    this.unsubscribe = eventBus.on(GAME_EVENTS.WORKSHOP_STATE_CHANGED, (snapshot) => {
      this.update(snapshot);
    });
    this.unsubAudio = eventBus.on(GAME_EVENTS.AUDIO_MUTED_CHANGED, () => {
      this.refreshMuteLabel();
    });
  }

  buildTopBar() {
    const { WIDTH } = GAME_DIMENSIONS;

    const topPanel = this.scene.add
      .rectangle(WIDTH / 2, 34, WIDTH - 48, 52, PALETTE_NUM.DEEP_PANEL, 0.96)
      .setStrokeStyle(2, PALETTE_NUM.ELECTRIC_CYAN);

    const badge = this.scene.add
      .rectangle(94, 34, 114, 30, PALETTE_NUM.MIDNIGHT_NAVY, 1)
      .setStrokeStyle(1.5, PALETTE_NUM.WARM_GOLD);

    const badgeText = this.scene.add
      .text(94, 34, 'G1605 // LAB', {
        fontFamily: 'Consolas, monospace',
        fontSize: '12px',
        fontStyle: 'bold',
        color: PALETTE_HEX.WARM_GOLD
      })
      .setOrigin(0.5);

    this.levelHeaderText = this.scene.add
      .text(162, 34, '', {
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: '15px',
        fontStyle: 'bold',
        color: PALETTE_HEX.PURE_WHITE
      })
      .setOrigin(0, 0.5);

    // 120s Countdown Timer
    this.timerBg = this.scene.add
      .rectangle(466, 34, 118, 34, PALETTE_NUM.MIDNIGHT_NAVY, 1)
      .setStrokeStyle(2, PALETTE_NUM.ELECTRIC_CYAN);

    this.timerText = this.scene.add
      .text(466, 34, '02:00', {
        fontFamily: 'Consolas, monospace',
        fontSize: '18px',
        fontStyle: 'bold',
        color: PALETTE_HEX.ELECTRIC_CYAN
      })
      .setOrigin(0.5);

    // Score & Calibrated Delivery Progress
    this.scoreText = this.scene.add
      .text(544, 34, 'SCORE 0', {
        fontFamily: 'Consolas, monospace',
        fontSize: '14px',
        fontStyle: 'bold',
        color: PALETTE_HEX.WARM_GOLD
      })
      .setOrigin(0, 0.5);

    this.deliveriesText = this.scene.add
      .text(656, 34, 'CALIB 0/5', {
        fontFamily: 'Consolas, monospace',
        fontSize: '14px',
        fontStyle: 'bold',
        color: PALETTE_HEX.LAVENDER
      })
      .setOrigin(0, 0.5);

    // Integrity meter
    const integrityLabel = this.scene.add
      .text(766, 25, 'INTEGRITY', {
        fontFamily: 'Consolas, monospace',
        fontSize: '10px',
        color: PALETTE_HEX.PURE_WHITE
      })
      .setOrigin(0, 0.5);

    this.integrityBg = this.scene.add
      .rectangle(812, 41, 92, 10, PALETTE_NUM.MIDNIGHT_NAVY, 1)
      .setStrokeStyle(1, PALETTE_NUM.STEEL_SLATE);

    this.integrityFill = this.scene.add
      .rectangle(767, 41, 90, 8, PALETTE_NUM.ELECTRIC_CYAN, 1)
      .setOrigin(0, 0.5);

    // Room State Badge
    this.roomBadgeBg = this.scene.add
      .rectangle(948, 34, 148, 30, PALETTE_NUM.MIDNIGHT_NAVY, 1)
      .setStrokeStyle(1.5, PALETTE_NUM.ELECTRIC_CYAN);

    this.roomBadgeText = this.scene.add
      .text(948, 34, '', {
        fontFamily: 'Consolas, monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: PALETTE_HEX.ELECTRIC_CYAN
      })
      .setOrigin(0.5);

    const [muteBg, muteLabel] = this.createActionButton(
      1058,
      34,
      58,
      30,
      'SFX',
      PALETTE_NUM.MIDNIGHT_NAVY,
      PALETTE_HEX.ELECTRIC_CYAN,
      () => {
        soundManager.toggleMute();
        eventBus.emit(GAME_EVENTS.AUDIO_MUTED_CHANGED, soundManager.isMuted());
      }
    );
    this.muteLabel = muteLabel;
    this.refreshMuteLabel();

    const restartBtn = this.createActionButton(
      1130,
      34,
      72,
      30,
      'RETRY',
      PALETTE_NUM.MIDNIGHT_NAVY,
      PALETTE_HEX.WARM_GOLD,
      () => this.onRestartLevel()
    );

    const titleBtn = this.createActionButton(
      1210,
      34,
      72,
      30,
      'TITLE',
      PALETTE_NUM.MIDNIGHT_NAVY,
      PALETTE_HEX.PURE_WHITE,
      () => this.onReturnToTitle()
    );

    this.elements.push(
      topPanel,
      badge,
      badgeText,
      this.levelHeaderText,
      this.timerBg,
      this.timerText,
      this.scoreText,
      this.deliveriesText,
      integrityLabel,
      this.integrityBg,
      this.integrityFill,
      this.roomBadgeBg,
      this.roomBadgeText,
      muteBg,
      muteLabel,
      ...restartBtn,
      ...titleBtn
    );
  }

  buildTelemetryDeck() {
    const panelX = 240;
    const panelY = 640;

    const deckBg = this.scene.add
      .rectangle(panelX, panelY, 432, 124, PALETTE_NUM.DEEP_PANEL, 0.95)
      .setStrokeStyle(2, PALETTE_NUM.LAVENDER);

    const deckTitle = this.scene.add.text(42, 588, 'REAL-TIME SIMULATION TELEMETRY', {
      fontFamily: 'Segoe UI, sans-serif',
      fontSize: '12px',
      fontStyle: 'bold',
      color: PALETTE_HEX.LAVENDER
    });

    this.resistanceReadout = this.scene.add.text(42, 614, '', {
      fontFamily: 'Consolas, monospace',
      fontSize: '15px',
      fontStyle: 'bold',
      color: PALETTE_HEX.WARM_GOLD
    });

    this.conveyorReadout = this.scene.add.text(42, 640, '', {
      fontFamily: 'Consolas, monospace',
      fontSize: '15px',
      color: PALETTE_HEX.ELECTRIC_CYAN
    });

    this.harmonicReadout = this.scene.add.text(42, 666, '', {
      fontFamily: 'Consolas, monospace',
      fontSize: '14px',
      color: PALETTE_HEX.PURE_WHITE
    });

    this.warningReadout = this.scene.add.text(42, 686, '', {
      fontFamily: 'Consolas, monospace',
      fontSize: '11px',
      fontStyle: 'bold',
      color: PALETTE_HEX.AMBER_WARNING
    });

    this.elements.push(
      deckBg,
      deckTitle,
      this.resistanceReadout,
      this.conveyorReadout,
      this.harmonicReadout,
      this.warningReadout
    );
  }

  buildControlPanel() {
    const panelX = 864;
    const panelY = 640;

    const panelBg = this.scene.add
      .rectangle(panelX, panelY, 784, 124, PALETTE_NUM.DEEP_PANEL, 0.95)
      .setStrokeStyle(2, PALETTE_NUM.ELECTRIC_CYAN);

    const controlLabel = this.scene.add.text(492, 588, 'COIL RHEOSTAT & COLLISION CONTROLS', {
      fontFamily: 'Segoe UI, sans-serif',
      fontSize: '12px',
      fontStyle: 'bold',
      color: PALETTE_HEX.ELECTRIC_CYAN
    });

    const stepConfigs = [
      { label: '-10 Ω', delta: -10, x: 526 },
      { label: '-5 Ω', delta: -5, x: 594 },
      { label: '-1 Ω', delta: -1, x: 658 },
      { label: '+1 Ω', delta: 1, x: 722 },
      { label: '+5 Ω', delta: 5, x: 786 },
      { label: '+10 Ω', delta: 10, x: 854 }
    ];

    stepConfigs.forEach(({ label, delta, x }) => {
      const [bg, text] = this.createActionButton(
        x,
        626,
        58,
        36,
        label,
        PALETTE_NUM.MIDNIGHT_NAVY,
        PALETTE_HEX.WARM_GOLD,
        () => eventBus.emit(GAME_EVENTS.RESISTANCE_ADJUSTED, delta)
      );
      this.stepButtons.push({ bg, text, delta });
      this.elements.push(bg, text);
    });

    // Fret Lift / Phase Dampener Button (SPACE)
    const [liftBg, liftLabel] = this.createActionButton(
      628,
      676,
      260,
      34,
      'FRET LIFT [SPACE] : READY',
      PALETTE_NUM.ELECTRIC_CYAN,
      PALETTE_HEX.MIDNIGHT_NAVY,
      () => eventBus.emit(GAME_EVENTS.DAMPENER_TRIGGERED)
    );
    this.liftBtnBg = liftBg;
    this.liftBtnLabel = liftLabel;

    // Room State Toggle Button (F)
    const frictionBtn = this.createActionButton(
      834,
      676,
      132,
      34,
      'ROOM MODE [F]',
      PALETTE_NUM.MIDNIGHT_NAVY,
      PALETTE_HEX.LAVENDER,
      () => eventBus.emit(GAME_EVENTS.ROOM_STATE_TOGGLED)
    );

    const levelHeader = this.scene.add.text(982, 588, 'LEVEL PROGRESSION', {
      fontFamily: 'Segoe UI, sans-serif',
      fontSize: '12px',
      fontStyle: 'bold',
      color: PALETTE_HEX.WARM_GOLD
    });

    this.elements.push(
      panelBg,
      controlLabel,
      liftBg,
      liftLabel,
      ...frictionBtn,
      levelHeader
    );

    LEVEL_DEFINITIONS.forEach((level, idx) => {
      const btnX = 1042 + idx * 124;
      const unlocked = progressionState.isLevelUnlocked(level.id);
      const [bg, label] = this.createActionButton(
        btnX,
        646,
        112,
        52,
        unlocked ? `${level.code}\n${level.targetOhms} Ω` : `${level.code}\nLOCKED`,
        PALETTE_NUM.MIDNIGHT_NAVY,
        unlocked ? PALETTE_HEX.PURE_WHITE : PALETTE_HEX.STEEL_SLATE,
        () => {
          if (!progressionState.isLevelUnlocked(level.id)) {
            soundManager.playCollision();
            return;
          }
          eventBus.emit(GAME_EVENTS.LEVEL_SELECTED, level.id);
        }
      );
      label.setAlign('center');
      this.levelButtons.set(level.id, { bg, label, level });
      this.elements.push(bg, label);
    });
  }

  createActionButton(x, y, width, height, labelText, fillColor, textColor, onClick) {
    const bg = this.scene.add
      .rectangle(x, y, width, height, fillColor, 1)
      .setStrokeStyle(1.5, PALETTE_NUM.STEEL_SLATE)
      .setInteractive({ useHandCursor: true });

    const label = this.scene.add
      .text(x, y, labelText, {
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: textColor
      })
      .setOrigin(0.5);

    bg.on('pointerover', () => {
      bg.setStrokeStyle(2, PALETTE_NUM.WARM_GOLD);
    });
    bg.on('pointerout', () => {
      bg.setStrokeStyle(1.5, PALETTE_NUM.STEEL_SLATE);
      bg.setScale(1);
      label.setScale(1);
    });
    bg.on('pointerdown', () => {
      soundManager.unlock();
      bg.setScale(0.95);
      label.setScale(0.95);
      this.scene.time.delayedCall(90, () => {
        if (bg && bg.scene) {
          bg.setScale(1);
        }
        if (label && label.scene) {
          label.setScale(1);
        }
      });
      onClick();
    });

    return [bg, label];
  }

  refreshMuteLabel() {
    if (!this.muteLabel) {
      return;
    }
    const muted = soundManager.isMuted();
    this.muteLabel.setText(muted ? 'MUTE' : 'SFX');
    this.muteLabel.setColor(muted ? PALETTE_HEX.CORAL_ALERT : PALETTE_HEX.ELECTRIC_CYAN);
  }

  formatTime(seconds) {
    const safeSeconds = Number.isFinite(seconds) ? seconds : 0;
    const clamped = Math.max(0, Math.ceil(safeSeconds));
    const mins = Math.floor(clamped / 60);
    const secs = clamped % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  update(snapshot) {
    if (!snapshot) {
      return;
    }
    const isHighFriction =
      snapshot.roomFrictionState === ROOM_FRICTION_STATES.HIGH_FRICTION;

    this.levelHeaderText.setText(`${snapshot.levelCode}: ${snapshot.levelName}`);

    // Timer
    this.timerText.setText(this.formatTime(snapshot.timeRemainingSeconds));
    if (snapshot.timeRemainingSeconds <= 15) {
      this.timerText.setColor(PALETTE_HEX.CORAL_ALERT);
      this.timerBg.setStrokeStyle(2, PALETTE_NUM.CORAL_ALERT);
    } else if (snapshot.timeRemainingSeconds <= 35) {
      this.timerText.setColor(PALETTE_HEX.WARM_GOLD);
      this.timerBg.setStrokeStyle(2, PALETTE_NUM.WARM_GOLD);
    } else {
      this.timerText.setColor(PALETTE_HEX.ELECTRIC_CYAN);
      this.timerBg.setStrokeStyle(2, PALETTE_NUM.ELECTRIC_CYAN);
    }

    // Score & deliveries
    this.scoreText.setText(`SCORE ${snapshot.score}`);
    this.deliveriesText.setText(
      `CALIB ${snapshot.calibratedDeliveries}/${snapshot.targetDeliveries}`
    );

    // Integrity bar
    const integrityRatio = Math.max(
      0,
      Math.min(1, snapshot.integrity / SIMULATION_RULES.MAX_INTEGRITY)
    );
    this.integrityFill.width = Math.max(2, 90 * integrityRatio);
    this.integrityFill.setFillStyle(
      integrityRatio <= 0.4
        ? PALETTE_NUM.CORAL_ALERT
        : integrityRatio <= 0.6
          ? PALETTE_NUM.WARM_GOLD
          : PALETTE_NUM.ELECTRIC_CYAN,
      1
    );

    // Room badge
    this.roomBadgeText.setText(isHighFriction ? 'HIGH-FRICTION' : 'ZERO-FRICTION');
    this.roomBadgeText.setColor(
      isHighFriction ? PALETTE_HEX.WARM_GOLD : PALETTE_HEX.ELECTRIC_CYAN
    );
    this.roomBadgeBg.setStrokeStyle(
      1.5,
      isHighFriction ? PALETTE_NUM.WARM_GOLD : PALETTE_NUM.ELECTRIC_CYAN
    );

    // Telemetry
    const lockTag = snapshot.isExactTarget
      ? 'EXACT'
      : snapshot.isCalibrated
        ? 'LOCKED'
        : 'TUNING';
    this.resistanceReadout.setText(
      `Res: ${snapshot.coilResistanceOhms} Ω (${snapshot.resistancePercent}%)  |  Target: ${snapshot.targetOhms} Ω (${lockTag})`
    );
    this.resistanceReadout.setColor(
      snapshot.isCalibrated ? PALETTE_HEX.ELECTRIC_CYAN : PALETTE_HEX.WARM_GOLD
    );

    this.conveyorReadout.setText(
      `Conveyor: ${snapshot.conveyorSpeed.toFixed(1)} u/s  |  Current: ${snapshot.currentAmps} A`
    );

    this.harmonicReadout.setText(
      `Match: ${snapshot.harmonicMatch}%  |  Collisions: ${snapshot.collisions}`
    );
    this.harmonicReadout.setColor(
      snapshot.collisions > 0 ? PALETTE_HEX.CORAL_ALERT : PALETTE_HEX.PURE_WHITE
    );

    if (snapshot.spacingWarning && snapshot.warningMessage) {
      this.warningReadout.setText(`⚠ ${snapshot.warningMessage}`);
      this.warningReadout.setColor(PALETTE_HEX.AMBER_WARNING);
    } else if (snapshot.collisions > 0) {
      this.warningReadout.setText(`COLLISION COUNT: ${snapshot.collisions}  •  USE FRET LIFT [SPACE]`);
      this.warningReadout.setColor(PALETTE_HEX.CORAL_ALERT);
    } else {
      this.warningReadout.setText('SPACING NOMINAL');
      this.warningReadout.setColor(PALETTE_HEX.SAGE_SAFE);
    }

    // Step button boundary dimming
    this.stepButtons.forEach(({ bg, text, delta }) => {
      const atLimit =
        (delta < 0 && snapshot.coilResistanceOhms <= RHEOSTAT_LIMITS.MIN_OHMS) ||
        (delta > 0 && snapshot.coilResistanceOhms >= RHEOSTAT_LIMITS.MAX_OHMS);
      bg.setAlpha(atLimit ? 0.45 : 1);
      text.setColor(atLimit ? PALETTE_HEX.STEEL_SLATE : PALETTE_HEX.WARM_GOLD);
    });

    // Dampener button status
    if (snapshot.dampenerActiveMs > 0) {
      this.liftBtnBg.setFillStyle(PALETTE_NUM.WARM_GOLD, 1);
      this.liftBtnLabel.setText(
        `LIFTING (${(snapshot.dampenerActiveMs / 1000).toFixed(1)}s)`
      );
      this.liftBtnLabel.setColor(PALETTE_HEX.MIDNIGHT_NAVY);
    } else if (snapshot.dampenerCooldownMs > 0) {
      this.liftBtnBg.setFillStyle(PALETTE_NUM.MIDNIGHT_NAVY, 1);
      this.liftBtnLabel.setText(
        `RECHARGING (${(snapshot.dampenerCooldownMs / 1000).toFixed(1)}s)`
      );
      this.liftBtnLabel.setColor(PALETTE_HEX.STEEL_SLATE);
    } else {
      this.liftBtnBg.setFillStyle(PALETTE_NUM.ELECTRIC_CYAN, 1);
      this.liftBtnLabel.setText('FRET LIFT [SPACE] : READY');
      this.liftBtnLabel.setColor(PALETTE_HEX.MIDNIGHT_NAVY);
    }

    // Level switcher highlight & lock state
    this.levelButtons.forEach(({ bg, label, level }, levelId) => {
      const unlocked = progressionState.isLevelUnlocked(levelId);
      const active = levelId === snapshot.levelId;
      label.setText(unlocked ? `${level.code}\n${level.targetOhms} Ω` : `${level.code}\nLOCKED`);
      bg.setFillStyle(
        active ? PALETTE_NUM.LAVENDER : PALETTE_NUM.MIDNIGHT_NAVY,
        unlocked ? 1 : 0.55
      );
      label.setColor(
        active
          ? PALETTE_HEX.MIDNIGHT_NAVY
          : unlocked
            ? PALETTE_HEX.PURE_WHITE
            : PALETTE_HEX.STEEL_SLATE
      );
    });
  }

  destroy() {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
    if (this.unsubAudio) {
      this.unsubAudio();
      this.unsubAudio = null;
    }
    this.elements.forEach((element) => element.destroy());
    this.elements = [];
    this.levelButtons.clear();
    this.stepButtons = [];
  }
}
