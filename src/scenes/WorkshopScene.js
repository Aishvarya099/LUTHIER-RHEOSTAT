import Phaser from 'phaser';
import { TEXTURE_KEYS } from '../assets/assetManifest.js';
import {
  CARRIAGE_WEIGHT_PROFILES,
  GAME_DIMENSIONS,
  GAME_EVENTS,
  RHEOSTAT_LIMITS,
  ROOM_FRICTION_STATES,
  SCENE_KEYS
} from '../config/constants.js';
import { PALETTE_HEX, PALETTE_NUM } from '../config/palette.js';
import { WorkshopState } from '../game/state/WorkshopState.js';
import { CollisionSystem } from '../game/systems/CollisionSystem.js';
import { clampDeltaSeconds, stepConveyorObject } from '../game/systems/Physics.js';
import { MiraAssistant } from '../ui/components/MiraAssistant.js';
import { WorkshopHud } from '../ui/components/WorkshopHud.js';
import { eventBus } from '../utils/eventBus.js';
import { soundManager } from '../utils/SoundManager.js';

const SLIDER_TRACK = Object.freeze({
  LEFT_X: 838,
  RIGHT_X: 1198,
  WIDTH: 360,
  Y: 288
});

const CONVEYOR_LAYOUT = Object.freeze({
  SPAWN_X: 112,
  EXIT_X: 1166,
  GATE_START_X: 984,
  GATE_X: 1054,
  RAIL_Y: 510,
  LIFT_Y: 444
});

/**
 * WorkshopScene orchestrates the 1280x720 Luthier Rheostat engineering simulation:
 * - Pre-level mission briefing overlay
 * - Animated MIRA assistant & live harmonic waveform oscilloscope
 * - Interactive draggable & keyboard-accessible rheostat slider (+1/-1/+5/-5/+10/-10)
 * - Speed-linked conveyor carriages, calibration gate scanner & collision cooldowns
 * - ZERO-FRICTION / HIGH-FRICTION room states
 * - 120s countdown timer, scoring, SFX, and level progression
 */
export class WorkshopScene extends Phaser.Scene {
  constructor() {
    super(SCENE_KEYS.WORKSHOP);
    this.workshopState = null;
    this.collisionSystem = new CollisionSystem();
    this.hud = null;
    this.mira = null;
    this.unsubscribers = [];
    this.carriages = [];
    this.obstacles = [];
    this.beltChevrons = [];
    this.briefingElements = [];
    this.nextCarriageSeq = 1;
    this.spawnTimerMs = 0;
    this.elapsedObstacleSec = 0;
    this.transitionScheduled = false;
    this.isBriefingActive = true;
  }

  create(data = {}) {
    const initialLevelId = data.levelId ?? 1;
    this.workshopState = new WorkshopState(initialLevelId);
    this.collisionSystem.reset();
    this.carriages = [];
    this.obstacles = [];
    this.beltChevrons = [];
    this.briefingElements = [];
    this.nextCarriageSeq = 1;
    this.spawnTimerMs = 2600;
    this.elapsedObstacleSec = 0;
    this.transitionScheduled = false;
    this.isBriefingActive = !data.skipBriefing;

    this.drawWorkshopEnvironment();

    this.mira = new MiraAssistant(
      this,
      268,
      217,
      488,
      278,
      this.workshopState.miraExpression,
      this.workshopState.miraMessage
    );

    this.buildCalibrationBay();
    this.buildConveyorArena();

    this.hud = new WorkshopHud(this, this.workshopState.getSnapshot(), {
      onReturnToTitle: () => this.scene.start(SCENE_KEYS.TITLE),
      onRestartLevel: () => this.restartCurrentLevel(true)
    });

    this.bindEvents();
    this.bindKeyboardControls();
    this.syncVisuals(this.workshopState.getSnapshot());

    if (this.isBriefingActive) {
      this.buildBriefingOverlay();
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
  }

  drawWorkshopEnvironment() {
    const { WIDTH, HEIGHT } = GAME_DIMENSIONS;

    this.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, PALETTE_NUM.MIDNIGHT_NAVY);

    const grid = this.add.graphics();
    grid.lineStyle(1, PALETTE_NUM.STEEL_SLATE, 0.2);
    for (let x = 0; x <= WIDTH; x += 40) {
      grid.lineBetween(x, 66, x, 568);
    }
    for (let y = 78; y <= 568; y += 40) {
      grid.lineBetween(0, y, WIDTH, y);
    }

    this.roomOverlay = this.add
      .rectangle(WIDTH / 2, 322, WIDTH - 48, 492, PALETTE_NUM.ELECTRIC_CYAN, 0.04)
      .setStrokeStyle(1.5, PALETTE_NUM.STEEL_SLATE, 0.55);
  }

  buildCalibrationBay() {
    const panelX = 892;
    const panelY = 217;

    this.add
      .rectangle(panelX, panelY, 728, 278, PALETTE_NUM.DEEP_PANEL, 0.94)
      .setStrokeStyle(2, PALETTE_NUM.ELECTRIC_CYAN);

    this.add.text(548, 92, 'SOUNDBOARD-FRET & COIL RHEOSTAT BENCH', {
      fontFamily: 'Segoe UI, sans-serif',
      fontSize: '13px',
      fontStyle: 'bold',
      color: PALETTE_HEX.ELECTRIC_CYAN
    });

    // Soundboard visual + harmonic oscilloscope on left half of bay
    this.soundboardGlow = this.add
      .rectangle(664, 214, 216, 152, PALETTE_NUM.ELECTRIC_CYAN, 0.06)
      .setStrokeStyle(1.5, PALETTE_NUM.WARM_GOLD, 0.7);

    this.soundboardImage = this.add
      .image(664, 194, TEXTURE_KEYS.SOUNDBOARD_BODY)
      .setScale(0.58);

    this.waveformGfx = this.add.graphics();

    this.calibrationStatusLabel = this.add
      .text(664, 274, 'TUNING...', {
        fontFamily: 'Consolas, monospace',
        fontSize: '13px',
        fontStyle: 'bold',
        color: PALETTE_HEX.WARM_GOLD
      })
      .setOrigin(0.5);

    this.roomEffectBanner = this.add
      .text(664, 322, '', {
        fontFamily: 'Consolas, monospace',
        fontSize: '12px',
        color: PALETTE_HEX.LAVENDER,
        align: 'center'
      })
      .setOrigin(0.5);

    // Interactive Rheostat Coil & Slider on right half of bay
    this.add.image(1018, 174, TEXTURE_KEYS.RHEOSTAT_COIL).setScale(1.42);

    this.coilNeedle = this.add
      .rectangle(1018, 134, 10, 42, PALETTE_NUM.WARM_GOLD, 1)
      .setStrokeStyle(1.5, PALETTE_NUM.PURE_WHITE);

    this.targetHeaderText = this.add
      .text(1018, 236, '', {
        fontFamily: 'Consolas, monospace',
        fontSize: '14px',
        fontStyle: 'bold',
        color: PALETTE_HEX.PURE_WHITE
      })
      .setOrigin(0.5);

    const railHitArea = this.add
      .rectangle(
        (SLIDER_TRACK.LEFT_X + SLIDER_TRACK.RIGHT_X) / 2,
        SLIDER_TRACK.Y,
        SLIDER_TRACK.WIDTH + 24,
        36,
        PALETTE_NUM.MIDNIGHT_NAVY,
        0.01
      )
      .setInteractive({ useHandCursor: true });

    this.add
      .rectangle(
        (SLIDER_TRACK.LEFT_X + SLIDER_TRACK.RIGHT_X) / 2,
        SLIDER_TRACK.Y,
        SLIDER_TRACK.WIDTH,
        10,
        PALETTE_NUM.MIDNIGHT_NAVY,
        1
      )
      .setStrokeStyle(1.5, PALETTE_NUM.STEEL_SLATE);

    this.sliderFill = this.add
      .rectangle(SLIDER_TRACK.LEFT_X, SLIDER_TRACK.Y, 100, 8, PALETTE_NUM.ELECTRIC_CYAN, 1)
      .setOrigin(0, 0.5);

    const targetRatio =
      (this.workshopState.targetOhms - RHEOSTAT_LIMITS.MIN_OHMS) /
      (RHEOSTAT_LIMITS.MAX_OHMS - RHEOSTAT_LIMITS.MIN_OHMS);
    const targetX = SLIDER_TRACK.LEFT_X + targetRatio * SLIDER_TRACK.WIDTH;

    this.targetMarker = this.add
      .rectangle(targetX, SLIDER_TRACK.Y, 6, 26, PALETTE_NUM.ELECTRIC_CYAN, 1)
      .setStrokeStyle(1, PALETTE_NUM.PURE_WHITE);

    this.targetMarkerLabel = this.add
      .text(targetX, SLIDER_TRACK.Y + 22, `${this.workshopState.targetOhms} Ω`, {
        fontFamily: 'Consolas, monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: PALETTE_HEX.ELECTRIC_CYAN
      })
      .setOrigin(0.5);

    this.sliderKnob = this.add
      .circle(SLIDER_TRACK.LEFT_X, SLIDER_TRACK.Y, 14, PALETTE_NUM.WARM_GOLD, 1)
      .setStrokeStyle(2.5, PALETTE_NUM.PURE_WHITE)
      .setInteractive({ useHandCursor: true, draggable: true });

    this.input.setDraggable(this.sliderKnob);

    this.sliderValueBadge = this.add
      .text(SLIDER_TRACK.LEFT_X, SLIDER_TRACK.Y - 26, '', {
        fontFamily: 'Consolas, monospace',
        fontSize: '13px',
        fontStyle: 'bold',
        color: PALETTE_HEX.WARM_GOLD
      })
      .setOrigin(0.5);

    this.add
      .text(SLIDER_TRACK.LEFT_X, SLIDER_TRACK.Y + 22, `${RHEOSTAT_LIMITS.MIN_OHMS} Ω (0%)`, {
        fontFamily: 'Consolas, monospace',
        fontSize: '11px',
        color: PALETTE_HEX.STEEL_SLATE
      })
      .setOrigin(0.5);

    this.add
      .text(SLIDER_TRACK.RIGHT_X, SLIDER_TRACK.Y + 22, `${RHEOSTAT_LIMITS.MAX_OHMS} Ω (100%)`, {
        fontFamily: 'Consolas, monospace',
        fontSize: '11px',
        color: PALETTE_HEX.STEEL_SLATE
      })
      .setOrigin(0.5);

    const setFromPointerX = (pointerX) => {
      if (this.isBriefingActive) {
        return;
      }
      soundManager.unlock();
      const clampedX = Math.min(
        SLIDER_TRACK.RIGHT_X,
        Math.max(SLIDER_TRACK.LEFT_X, pointerX)
      );
      const ratio = (clampedX - SLIDER_TRACK.LEFT_X) / SLIDER_TRACK.WIDTH;
      const ohms = Math.round(
        RHEOSTAT_LIMITS.MIN_OHMS +
          ratio * (RHEOSTAT_LIMITS.MAX_OHMS - RHEOSTAT_LIMITS.MIN_OHMS)
      );
      this.applyResistanceChange(ohms);
    };

    railHitArea.on('pointerdown', (pointer) => {
      setFromPointerX(pointer.x);
    });

    this.sliderKnob.on('drag', (_pointer, dragX) => {
      setFromPointerX(dragX);
    });
  }

  buildConveyorArena() {
    const { WIDTH } = GAME_DIMENSIONS;

    this.add
      .rectangle(WIDTH / 2, 466, WIDTH - 48, 196, PALETTE_NUM.DEEP_PANEL, 0.92)
      .setStrokeStyle(2, PALETTE_NUM.LAVENDER);

    this.add.text(44, 380, 'CONVEYOR TRANSPORT RAIL & DISSONANT STRING-TENSION GATES', {
      fontFamily: 'Segoe UI, sans-serif',
      fontSize: '13px',
      fontStyle: 'bold',
      color: PALETTE_HEX.LAVENDER
    });

    this.add
      .text(WIDTH - 44, 380, 'SPACE / W = FRET LIFT OVER TENSION OBSTACLES', {
        fontFamily: 'Consolas, monospace',
        fontSize: '12px',
        color: PALETTE_HEX.WARM_GOLD
      })
      .setOrigin(1, 0);

    this.arenaWarningBanner = this.add
      .text(WIDTH / 2, 380, '', {
        fontFamily: 'Consolas, monospace',
        fontSize: '12px',
        fontStyle: 'bold',
        color: PALETTE_HEX.AMBER_WARNING
      })
      .setOrigin(0.5, 0)
      .setVisible(false);

    this.railBase = this.add
      .rectangle(WIDTH / 2, CONVEYOR_LAYOUT.RAIL_Y + 14, WIDTH - 140, 18, PALETTE_NUM.MIDNIGHT_NAVY, 1)
      .setStrokeStyle(1.5, PALETTE_NUM.STEEL_SLATE);

    this.railLine = this.add.rectangle(
      WIDTH / 2,
      CONVEYOR_LAYOUT.RAIL_Y + 14,
      WIDTH - 160,
      3,
      PALETTE_NUM.ELECTRIC_CYAN,
      0.85
    );

    for (let x = 100; x <= 1160; x += 50) {
      const chevron = this.add
        .text(x, CONVEYOR_LAYOUT.RAIL_Y + 14, '>>', {
          fontFamily: 'Consolas, monospace',
          fontSize: '12px',
          fontStyle: 'bold',
          color: PALETTE_HEX.ELECTRIC_CYAN
        })
        .setOrigin(0.5)
        .setAlpha(0.55);
      this.beltChevrons.push(chevron);
    }

    // Resonance Calibration Gate
    this.gateZoneHighlight = this.add.rectangle(
      (CONVEYOR_LAYOUT.GATE_START_X + CONVEYOR_LAYOUT.GATE_X) / 2 + 12,
      476,
      96,
      106,
      PALETTE_NUM.ELECTRIC_CYAN,
      0.08
    );

    this.gateFrame = this.add
      .image(CONVEYOR_LAYOUT.GATE_X, 466, TEXTURE_KEYS.RESONANCE_GATE)
      .setScale(0.92, 1.05);

    this.gateHeader = this.add
      .text(CONVEYOR_LAYOUT.GATE_X, 416, `GATE\n${this.workshopState.targetOhms} Ω`, {
        fontFamily: 'Consolas, monospace',
        fontSize: '12px',
        fontStyle: 'bold',
        color: PALETTE_HEX.ELECTRIC_CYAN,
        align: 'center'
      })
      .setOrigin(0.5);

    // Dissonant string-tension obstacles
    const obstacleColumns =
      this.workshopState.level.obstacleColumns ??
      (this.workshopState.level.obstacleCount >= 3 ? [380, 610, 840] : [450, 760]);

    obstacleColumns.forEach((colX, idx) => {
      const stringLine = this.add.rectangle(
        colX,
        462,
        3,
        122,
        PALETTE_NUM.CORAL_ALERT,
        0.5
      );
      const sprite = this.add.image(colX, 420, TEXTURE_KEYS.DISSONANT_NODE);
      const tag = this.add
        .text(colX, 544, `TENSION-${idx + 1}`, {
          fontFamily: 'Consolas, monospace',
          fontSize: '10px',
          color: PALETTE_HEX.CORAL_ALERT
        })
        .setOrigin(0.5);

      this.obstacles.push({
        id: `obs-${idx}`,
        x: colX,
        y: 420,
        phaseOffset: idx * 1.9,
        stringLine,
        sprite,
        tag
      });
    });

    this.spawnCarriage();
  }

  buildBriefingOverlay() {
    const { WIDTH, HEIGHT } = GAME_DIMENSIONS;
    const lvl = this.workshopState.level;
    const isHigh = lvl.defaultRoomState === ROOM_FRICTION_STATES.HIGH_FRICTION;

    const backdrop = this.add
      .rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, PALETTE_NUM.MIDNIGHT_NAVY, 0.78)
      .setDepth(50)
      .setInteractive();

    const modal = this.add
      .rectangle(WIDTH / 2, HEIGHT / 2, 760, 430, PALETTE_NUM.DEEP_PANEL, 0.98)
      .setStrokeStyle(2.5, PALETTE_NUM.ELECTRIC_CYAN)
      .setDepth(51);

    const header = this.add
      .text(WIDTH / 2, 186, `${lvl.code} BRIEFING // ${lvl.name.toUpperCase()}`, {
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: '26px',
        fontStyle: 'bold',
        color: PALETTE_HEX.ELECTRIC_CYAN
      })
      .setOrigin(0.5)
      .setDepth(52);

    const lines = [
      `1. TARGET RESISTANCE: Tune the rheostat to ${lvl.targetOhms} Ω (±${lvl.toleranceOhms} Ω) before soundboards reach the Resonance Gate.`,
      `2. ROOM PHYSICS (${lvl.defaultRoomState.replace('_', '-')}): ${
        isHigh
          ? '0.65x conveyor speed with instant braking. Toggle [F] anytime to boost speed.'
          : '1.35x conveyor speed with momentum glide and extended 1.4s Fret Lift.'
      }`,
      `3. COLLISION PREVENTION: Press [SPACE] / [W] / [↑] or FRET LIFT to raise carriages safely over dissonant string-tension gates.`,
      `4. GOAL & TIMER: Calibrate ${lvl.targetDeliveries} soundboards within ${lvl.timeLimitSeconds}s. Avoid collisions for a +500 bonus!`
    ];

    const body = this.add
      .text(WIDTH / 2 - 332, 232, lines.join('\n\n'), {
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: '15px',
        lineSpacing: 4,
        color: PALETTE_HEX.PURE_WHITE,
        wordWrap: { width: 664 }
      })
      .setDepth(52);

    const startBg = this.add
      .rectangle(WIDTH / 2, 496, 330, 54, PALETTE_NUM.ELECTRIC_CYAN, 1)
      .setStrokeStyle(2, PALETTE_NUM.PURE_WHITE)
      .setDepth(52)
      .setInteractive({ useHandCursor: true });

    const startLabel = this.add
      .text(WIDTH / 2, 496, 'START CALIBRATION [ENTER / SPACE]', {
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: '15px',
        fontStyle: 'bold',
        color: PALETTE_HEX.MIDNIGHT_NAVY
      })
      .setOrigin(0.5)
      .setDepth(52);

    startBg.on('pointerover', () => startBg.setFillStyle(PALETTE_NUM.WARM_GOLD, 1));
    startBg.on('pointerout', () => startBg.setFillStyle(PALETTE_NUM.ELECTRIC_CYAN, 1));
    startBg.on('pointerdown', () => {
      soundManager.unlock();
      this.dismissBriefing();
    });

    this.briefingElements.push(backdrop, modal, header, body, startBg, startLabel);
  }

  dismissBriefing() {
    if (!this.isBriefingActive) {
      return;
    }
    this.isBriefingActive = false;
    soundManager.playCalibrationLock();
    this.briefingElements.forEach((el) => el.destroy());
    this.briefingElements = [];
  }

  spawnCarriage() {
    if (this.workshopState.isFinished) {
      return;
    }
    const seq = this.nextCarriageSeq;
    const id = `carriage-${seq}`;
    this.nextCarriageSeq += 1;

    const weightProfile =
      CARRIAGE_WEIGHT_PROFILES[(seq - 1) % CARRIAGE_WEIGHT_PROFILES.length];

    const sprite = this.add
      .image(
        CONVEYOR_LAYOUT.SPAWN_X,
        CONVEYOR_LAYOUT.RAIL_Y - 6,
        TEXTURE_KEYS.CONVEYOR_CARRIAGE
      )
      .setScale(weightProfile.scale);

    const shieldRing = this.add
      .ellipse(
        CONVEYOR_LAYOUT.SPAWN_X,
        CONVEYOR_LAYOUT.RAIL_Y - 6,
        88,
        52,
        PALETTE_NUM.ELECTRIC_CYAN,
        0.18
      )
      .setStrokeStyle(1.5, PALETTE_NUM.ELECTRIC_CYAN)
      .setVisible(false);

    const chargeBg = this.add
      .rectangle(CONVEYOR_LAYOUT.SPAWN_X, CONVEYOR_LAYOUT.RAIL_Y - 36, 48, 6, PALETTE_NUM.MIDNIGHT_NAVY, 0.9)
      .setStrokeStyle(1, PALETTE_NUM.STEEL_SLATE)
      .setVisible(false);

    const chargeFill = this.add
      .rectangle(CONVEYOR_LAYOUT.SPAWN_X - 23, CONVEYOR_LAYOUT.RAIL_Y - 36, 2, 4, PALETTE_NUM.ELECTRIC_CYAN, 1)
      .setOrigin(0, 0.5)
      .setVisible(false);

    this.carriages.push({
      id,
      active: true,
      lane: 0,
      x: CONVEYOR_LAYOUT.SPAWN_X,
      y: CONVEYOR_LAYOUT.RAIL_Y - 6,
      vx: this.workshopState.conveyorSpeed,
      mass: weightProfile.mass,
      dragFactor: weightProfile.dragFactor,
      momentumFactor: weightProfile.momentumFactor,
      width: weightProfile.width,
      height: weightProfile.height,
      spacingWarning: false,
      isLifted: false,
      delivered: false,
      calibrationCharge: 0,
      collisionCooldownMs: 0,
      collidedObstacleIds: new Set(),
      clearedObstacleIds: new Set(),
      sprite,
      shieldRing,
      chargeBg,
      chargeFill
    });
  }

  bindEvents() {
    this.unsubscribers.push(
      eventBus.on(GAME_EVENTS.RESISTANCE_ADJUSTED, (delta) => {
        if (this.isBriefingActive) {
          return;
        }
        this.applyResistanceChange(this.workshopState.coilResistanceOhms + delta);
      }),
      eventBus.on(GAME_EVENTS.RESISTANCE_SET, (ohms) => {
        if (this.isBriefingActive) {
          return;
        }
        this.applyResistanceChange(ohms);
      }),
      eventBus.on(GAME_EVENTS.ROOM_STATE_TOGGLED, () => {
        if (this.isBriefingActive || this.workshopState.isFinished) {
          return;
        }
        this.workshopState.toggleRoomFrictionState();
        const isHigh =
          this.workshopState.roomFrictionState === ROOM_FRICTION_STATES.HIGH_FRICTION;
        soundManager.playRoomToggle(isHigh);
      }),
      eventBus.on(GAME_EVENTS.DAMPENER_TRIGGERED, () => {
        if (this.isBriefingActive) {
          return;
        }
        if (this.workshopState.triggerDampener()) {
          soundManager.playDampenerPulse();
        }
      }),
      eventBus.on(GAME_EVENTS.LEVEL_SELECTED, (levelId) => {
        soundManager.unlock();
        this.scene.restart({ levelId });
      }),
      eventBus.on(GAME_EVENTS.WORKSHOP_STATE_CHANGED, (snapshot) => {
        this.syncVisuals(snapshot);
      })
    );
  }

  bindKeyboardControls() {
    const kb = this.input.keyboard;
    kb.addCapture(['SPACE', 'UP', 'DOWN', 'LEFT', 'RIGHT']);

    kb.on('keydown-ENTER', () => {
      soundManager.unlock();
      if (this.isBriefingActive) {
        this.dismissBriefing();
      }
    });

    kb.on('keydown-LEFT', (event) => {
      if (this.isBriefingActive) {
        return;
      }
      soundManager.unlock();
      const step = event.shiftKey
        ? -RHEOSTAT_LIMITS.COARSE_STEP_OHMS
        : -RHEOSTAT_LIMITS.FINE_STEP_OHMS;
      this.applyResistanceChange(this.workshopState.coilResistanceOhms + step);
    });
    kb.on('keydown-RIGHT', (event) => {
      if (this.isBriefingActive) {
        return;
      }
      soundManager.unlock();
      const step = event.shiftKey
        ? RHEOSTAT_LIMITS.COARSE_STEP_OHMS
        : RHEOSTAT_LIMITS.FINE_STEP_OHMS;
      this.applyResistanceChange(this.workshopState.coilResistanceOhms + step);
    });
    kb.on('keydown-A', () => {
      if (this.isBriefingActive) {
        return;
      }
      soundManager.unlock();
      this.applyResistanceChange(this.workshopState.coilResistanceOhms - 1);
    });
    kb.on('keydown-D', () => {
      if (this.isBriefingActive) {
        return;
      }
      soundManager.unlock();
      this.applyResistanceChange(this.workshopState.coilResistanceOhms + 1);
    });
    kb.on('keydown-Q', () => {
      if (this.isBriefingActive) {
        return;
      }
      soundManager.unlock();
      this.applyResistanceChange(this.workshopState.coilResistanceOhms - 5);
    });
    kb.on('keydown-E', () => {
      if (this.isBriefingActive) {
        return;
      }
      soundManager.unlock();
      this.applyResistanceChange(this.workshopState.coilResistanceOhms + 5);
    });
    kb.on('keydown-SPACE', () => {
      soundManager.unlock();
      if (this.isBriefingActive) {
        this.dismissBriefing();
        return;
      }
      if (this.workshopState.triggerDampener()) {
        soundManager.playDampenerPulse();
      }
    });
    kb.on('keydown-UP', () => {
      if (this.isBriefingActive) {
        return;
      }
      soundManager.unlock();
      if (this.workshopState.triggerDampener()) {
        soundManager.playDampenerPulse();
      }
    });
    kb.on('keydown-W', () => {
      if (this.isBriefingActive) {
        return;
      }
      soundManager.unlock();
      if (this.workshopState.triggerDampener()) {
        soundManager.playDampenerPulse();
      }
    });
    kb.on('keydown-F', () => {
      if (this.isBriefingActive) {
        return;
      }
      soundManager.unlock();
      eventBus.emit(GAME_EVENTS.ROOM_STATE_TOGGLED);
    });
    kb.on('keydown-M', () => {
      soundManager.toggleMute();
      eventBus.emit(GAME_EVENTS.AUDIO_MUTED_CHANGED, soundManager.isMuted());
    });
    kb.on('keydown-R', () => {
      this.restartCurrentLevel(true);
    });
    kb.on('keydown-ESC', () => {
      this.scene.start(SCENE_KEYS.TITLE);
    });
  }

  applyResistanceChange(nextOhms) {
    const prevCalibrated = this.workshopState.isCalibrated;
    const changed = this.workshopState.setResistance(nextOhms);

    if (changed) {
      if (this.workshopState.isCalibrated && !prevCalibrated) {
        soundManager.playCalibrationLock();
      } else {
        soundManager.playRheostatAdjust(
          this.workshopState.coilResistanceOhms,
          this.workshopState.isCalibrated
        );
      }
    }
  }

  syncVisuals(snapshot) {
    const ratio =
      (snapshot.coilResistanceOhms - RHEOSTAT_LIMITS.MIN_OHMS) /
      (RHEOSTAT_LIMITS.MAX_OHMS - RHEOSTAT_LIMITS.MIN_OHMS);

    const knobX = SLIDER_TRACK.LEFT_X + ratio * SLIDER_TRACK.WIDTH;
    this.sliderKnob.x = knobX;
    this.sliderFill.width = Math.max(4, ratio * SLIDER_TRACK.WIDTH);
    this.sliderValueBadge.x = knobX;
    this.sliderValueBadge.setText(`${snapshot.coilResistanceOhms} Ω (${snapshot.resistancePercent}%)`);

    this.coilNeedle.x = 918 + ratio * 200;

    const isCalibrated = snapshot.isCalibrated;
    this.sliderFill.setFillStyle(
      isCalibrated ? PALETTE_NUM.ELECTRIC_CYAN : PALETTE_NUM.WARM_GOLD,
      1
    );
    this.sliderKnob.setFillStyle(
      isCalibrated ? PALETTE_NUM.ELECTRIC_CYAN : PALETTE_NUM.WARM_GOLD,
      1
    );
    this.calibrationStatusLabel.setText(
      snapshot.isExactTarget
        ? `EXACT ${snapshot.targetOhms} Ω LOCK!`
        : isCalibrated
          ? `CALIBRATED (${snapshot.coilResistanceOhms} Ω)`
          : `OFF-TARGET (${snapshot.coilResistanceOhms} Ω)`
    );
    this.calibrationStatusLabel.setColor(
      isCalibrated ? PALETTE_HEX.ELECTRIC_CYAN : PALETTE_HEX.WARM_GOLD
    );
    this.soundboardGlow.setStrokeStyle(
      isCalibrated ? 2.5 : 1.5,
      isCalibrated ? PALETTE_NUM.ELECTRIC_CYAN : PALETTE_NUM.WARM_GOLD
    );

    this.targetHeaderText.setText(
      `TARGET: ${snapshot.targetOhms} Ω (±${snapshot.toleranceOhms} Ω)  •  CURRENT: ${snapshot.coilResistanceOhms} Ω`
    );
    this.targetHeaderText.setColor(
      isCalibrated ? PALETTE_HEX.ELECTRIC_CYAN : PALETTE_HEX.PURE_WHITE
    );

    this.gateFrame.setTint(isCalibrated ? PALETTE_NUM.ELECTRIC_CYAN : PALETTE_NUM.WARM_GOLD);
    this.gateZoneHighlight.setFillStyle(
      isCalibrated ? PALETTE_NUM.ELECTRIC_CYAN : PALETTE_NUM.WARM_GOLD,
      isCalibrated ? 0.14 : 0.06
    );
    this.gateHeader.setColor(
      isCalibrated ? PALETTE_HEX.ELECTRIC_CYAN : PALETTE_HEX.WARM_GOLD
    );

    const isHighFriction =
      snapshot.roomFrictionState === ROOM_FRICTION_STATES.HIGH_FRICTION;
    this.roomOverlay.setFillStyle(
      isHighFriction ? PALETTE_NUM.WARM_GOLD : PALETTE_NUM.ELECTRIC_CYAN,
      0.045
    );
    this.roomOverlay.setStrokeStyle(
      1.5,
      isHighFriction ? PALETTE_NUM.WARM_GOLD : PALETTE_NUM.ELECTRIC_CYAN,
      0.55
    );
    this.railLine.setFillStyle(
      isHighFriction ? PALETTE_NUM.WARM_GOLD : PALETTE_NUM.ELECTRIC_CYAN,
      0.9
    );
    this.roomEffectBanner.setText(
      isHighFriction
        ? 'HIGH-FRICTION: 0.65x Speed\nInstant Brake • 1.65s Lift'
        : 'ZERO-FRICTION: 1.35x Speed\nMomentum Glide • 1.4s Lift'
    );
    this.roomEffectBanner.setColor(
      isHighFriction ? PALETTE_HEX.WARM_GOLD : PALETTE_HEX.ELECTRIC_CYAN
    );
  }

  drawHarmonicWaveform(timeSec) {
    if (!this.waveformGfx || !this.workshopState) {
      return;
    }
    const g = this.waveformGfx;
    g.clear();

    const startX = 574;
    const width = 180;
    const baseY = 246;
    const deltaOhms = Math.abs(
      this.workshopState.coilResistanceOhms - this.workshopState.targetOhms
    );
    const dissonance = Math.min(1, deltaOhms / 35);
    const waveColor = this.workshopState.isCalibrated
      ? PALETTE_NUM.ELECTRIC_CYAN
      : PALETTE_NUM.WARM_GOLD;

    g.lineStyle(2, waveColor, 0.95);
    g.beginPath();
    for (let i = 0; i <= 36; i += 1) {
      const px = startX + (i / 36) * width;
      const harmonic = Math.sin(i * 0.45 - timeSec * 6);
      const jitter = dissonance * Math.sin(i * 1.9 + timeSec * 14) * 9;
      const py = baseY + harmonic * 7 + jitter;
      if (i === 0) {
        g.moveTo(px, py);
      } else {
        g.lineTo(px, py);
      }
    }
    g.strokePath();
  }

  update(time, delta) {
    if (!this.workshopState) {
      return;
    }

    this.drawHarmonicWaveform(time / 1000);

    if (this.isBriefingActive) {
      return;
    }

    if (this.workshopState.isFinished) {
      if (!this.transitionScheduled) {
        this.transitionScheduled = true;
        if (this.workshopState.outcome === 'complete') {
          soundManager.playLevelComplete();
        } else {
          soundManager.playLevelFail();
        }
        const finalSnapshot = this.workshopState.getSnapshot();
        this.time.delayedCall(750, () => {
          this.scene.start(SCENE_KEYS.RESULT, { snapshot: finalSnapshot });
        });
      }
      return;
    }

    const deltaSeconds = clampDeltaSeconds(delta / 1000);
    this.workshopState.step(delta);

    // Animate conveyor chevrons
    const pxSpeed = this.workshopState.conveyorSpeed;
    this.beltChevrons.forEach((chevron) => {
      chevron.x += pxSpeed * deltaSeconds;
      if (chevron.x > 1175) {
        chevron.x = 95;
      }
    });

    // Spawn carriages periodically
    this.spawnTimerMs -= delta;
    if (this.spawnTimerMs <= 0 && this.carriages.length < 6) {
      this.spawnCarriage();
      this.spawnTimerMs = this.workshopState.level.spawnIntervalMs;
    }

    // Update oscillating dissonant string-tension obstacles
    this.elapsedObstacleSec += deltaSeconds;
    const oscSpeed = this.workshopState.level.obstacleSpeed * 1.9;
    this.obstacles.forEach((obs) => {
      const wave = Math.sin(this.elapsedObstacleSec * oscSpeed + obs.phaseOffset);
      obs.y = 452 + wave * 44;
      obs.sprite.y = obs.y;
      obs.sprite.angle += 90 * deltaSeconds;
      const isDanger = obs.y >= 466;
      obs.stringLine.setFillStyle(
        isDanger ? PALETTE_NUM.CORAL_ALERT : PALETTE_NUM.LAVENDER,
        isDanger ? 0.85 : 0.38
      );
    });

    // Update moving soundboard carriages with delta-time mass/friction physics
    const isLifting = this.workshopState.dampenerActiveMs > 0;
    this.carriages.forEach((carriage) => {
      if (!carriage.active) {
        return;
      }

      if (carriage.collisionCooldownMs > 0) {
        carriage.collisionCooldownMs = Math.max(0, carriage.collisionCooldownMs - delta);
      }

      stepConveyorObject(
        carriage,
        pxSpeed,
        this.workshopState.roomFrictionState,
        deltaSeconds
      );
      carriage.isLifted = isLifting;
      const targetY = isLifting ? CONVEYOR_LAYOUT.LIFT_Y : CONVEYOR_LAYOUT.RAIL_Y - 6;
      carriage.y += (targetY - carriage.y) * Math.min(1, 18 * deltaSeconds);

      carriage.sprite.setPosition(carriage.x, carriage.y);
      carriage.shieldRing.setPosition(carriage.x, carriage.y);

      // Cooldown blink feedback
      const inGrace =
        carriage.collisionCooldownMs > 0 || this.workshopState.collisionCooldownMs > 0;
      carriage.sprite.setAlpha(
        inGrace ? (Math.floor(time / 80) % 2 === 0 ? 0.48 : 0.95) : 1
      );

      // Calibration zone charging inside Resonance Gate
      const inCalibrationZone =
        !carriage.delivered &&
        carriage.x >= CONVEYOR_LAYOUT.GATE_START_X &&
        carriage.x <= CONVEYOR_LAYOUT.GATE_X + 20;

      if (inCalibrationZone) {
        if (this.workshopState.isCalibrated) {
          carriage.calibrationCharge = Math.min(
            1,
            carriage.calibrationCharge + 2.6 * deltaSeconds
          );
        }
        carriage.chargeBg.setVisible(true).setPosition(carriage.x, carriage.y - 32);
        carriage.chargeFill
          .setVisible(true)
          .setPosition(carriage.x - 23, carriage.y - 32);
        carriage.chargeFill.width = Math.max(2, 46 * carriage.calibrationCharge);
        carriage.chargeFill.setFillStyle(
          this.workshopState.isCalibrated ? PALETTE_NUM.ELECTRIC_CYAN : PALETTE_NUM.WARM_GOLD,
          1
        );
      } else {
        carriage.chargeBg.setVisible(false);
        carriage.chargeFill.setVisible(false);
      }

      // Resonance gate delivery check (guarded against duplicate scoring)
      if (!carriage.delivered && carriage.x >= CONVEYOR_LAYOUT.GATE_X) {
        carriage.delivered = true;
        carriage.chargeBg.setVisible(false);
        carriage.chargeFill.setVisible(false);

        const result = this.workshopState.recordGateDelivery(
          carriage.id,
          carriage.calibrationCharge
        );
        if (!result.duplicate) {
          if (result.calibrated) {
            soundManager.playCalibrationSuccess();
            this.spawnFloatingText(
              CONVEYOR_LAYOUT.GATE_X,
              440,
              `+${result.pointsEarned} SAFE DELIVERY`,
              PALETTE_HEX.SAGE_SAFE
            );
            carriage.sprite.setTint(PALETTE_NUM.SAGE_SAFE);
            this.gateZoneHighlight.setFillStyle(PALETTE_NUM.SAGE_SAFE, 0.24);
            this.time.delayedCall(260, () => {
              if (this.gateZoneHighlight && this.gateZoneHighlight.scene) {
                this.gateZoneHighlight.setFillStyle(
                  this.workshopState.isCalibrated
                    ? PALETTE_NUM.ELECTRIC_CYAN
                    : PALETTE_NUM.WARM_GOLD,
                  this.workshopState.isCalibrated ? 0.14 : 0.06
                );
              }
            });
          } else {
            this.spawnFloatingText(
              CONVEYOR_LAYOUT.GATE_X,
              440,
              `NEED ${this.workshopState.targetOhms} Ω`,
              PALETTE_HEX.WARM_GOLD
            );
          }
        }
      }

      if (carriage.x >= CONVEYOR_LAYOUT.EXIT_X) {
        carriage.active = false;
        carriage.sprite.destroy();
        carriage.shieldRing.destroy();
        carriage.chargeBg.destroy();
        carriage.chargeFill.destroy();
      }
    });

    this.carriages = this.carriages.filter((c) => c.active);

    // Same-lane AABB collision detection, spacing warnings, & safe obstacle clearances
    const colRes = this.collisionSystem.evaluate({
      carriages: this.carriages,
      obstacles: this.obstacles,
      railY: CONVEYOR_LAYOUT.RAIL_Y - 6,
      roomFrictionState: this.workshopState.roomFrictionState,
      globalCollisionCooldownMs: this.workshopState.collisionCooldownMs
    });

    this.workshopState.setSpacingWarning(colRes.hasWarning, colRes.warningMessage);
    if (this.arenaWarningBanner) {
      this.arenaWarningBanner.setVisible(colRes.hasWarning);
      if (colRes.hasWarning) {
        this.arenaWarningBanner.setText(`⚠ ${colRes.warningMessage}`);
      }
    }

    // Update amber warning / lift shield ring visuals
    for (let i = 0; i < this.carriages.length; i += 1) {
      const c = this.carriages[i];
      if (isLifting) {
        c.shieldRing.setVisible(true);
        c.shieldRing.setFillStyle(PALETTE_NUM.ELECTRIC_CYAN, 0.18);
        c.shieldRing.setStrokeStyle(1.5, PALETTE_NUM.ELECTRIC_CYAN);
      } else if (c.spacingWarning) {
        c.shieldRing.setVisible(true);
        c.shieldRing.setFillStyle(PALETTE_NUM.AMBER_WARNING, 0.18);
        c.shieldRing.setStrokeStyle(2, PALETTE_NUM.AMBER_WARNING);
      } else {
        c.shieldRing.setVisible(false);
      }
    }

    const triggerCollisionFeedback = (carriage, labelText) => {
      soundManager.playCollision();
      this.cameras.main.shake(140, 0.006);
      carriage.sprite.setTint(PALETTE_NUM.CORAL_ALERT);
      this.time.delayedCall(300, () => {
        if (carriage.active && carriage.sprite && carriage.sprite.scene) {
          carriage.sprite.clearTint();
        }
      });
      this.spawnFloatingText(
        carriage.x,
        carriage.y - 30,
        labelText,
        PALETTE_HEX.CORAL_ALERT
      );
    };

    colRes.obstacleHits.forEach(({ carriage }) => {
      if (this.workshopState.recordCollision()) {
        triggerCollisionFeedback(carriage, 'COLLISION! -100');
      }
    });

    colRes.objectHits.forEach(({ trailing, leading }) => {
      if (this.workshopState.recordCollision()) {
        triggerCollisionFeedback(trailing, 'LANE COLLISION! -100');
        leading.sprite.setTint(PALETTE_NUM.CORAL_ALERT);
        this.time.delayedCall(300, () => {
          if (leading.active && leading.sprite && leading.sprite.scene) {
            leading.sprite.clearTint();
          }
        });
      }
    });

    colRes.obstacleClearances.forEach(({ carriage, obstacle }) => {
      const clearanceKey = `${carriage.id}:${obstacle.id}`;
      if (this.workshopState.recordSafeClearance(clearanceKey)) {
        this.spawnFloatingText(
          carriage.x,
          carriage.y - 26,
          '+50 CLEAR',
          PALETTE_HEX.LAVENDER
        );
      }
    });
  }

  spawnFloatingText(x, y, message, color) {
    const label = this.add
      .text(x, y, message, {
        fontFamily: 'Consolas, monospace',
        fontSize: '13px',
        fontStyle: 'bold',
        color
      })
      .setOrigin(0.5);

    this.tweens.add({
      targets: label,
      y: y - 34,
      alpha: 0,
      duration: 820,
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy()
    });
  }

  restartCurrentLevel(skipBriefing = false) {
    soundManager.unlock();
    this.scene.restart({
      levelId: this.workshopState.levelId,
      skipBriefing
    });
  }

  cleanup() {
    this.unsubscribers.forEach((unsubscribe) => unsubscribe());
    this.unsubscribers = [];
    this.collisionSystem.reset();
    if (this.hud) {
      this.hud.destroy();
      this.hud = null;
    }
    if (this.mira) {
      this.mira.destroy();
      this.mira = null;
    }
    this.briefingElements.forEach((el) => el.destroy());
    this.briefingElements = [];
    this.carriages.forEach((c) => {
      c.sprite.destroy();
      c.shieldRing.destroy();
      c.chargeBg.destroy();
      c.chargeFill.destroy();
    });
    this.carriages = [];
    this.obstacles = [];
    this.beltChevrons = [];
  }
}
