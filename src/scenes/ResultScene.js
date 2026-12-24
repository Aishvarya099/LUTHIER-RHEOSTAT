import Phaser from 'phaser';
import {
  GAME_DIMENSIONS,
  LEVEL_DEFINITIONS,
  MIRA_EXPRESSIONS,
  SCENE_KEYS,
  SIMULATION_RULES
} from '../config/constants.js';
import { PALETTE_HEX, PALETTE_NUM } from '../config/palette.js';
import { progressionState } from '../game/state/ProgressionState.js';
import { MiraAssistant } from '../ui/components/MiraAssistant.js';
import { soundManager } from '../utils/SoundManager.js';

/**
 * ResultScene displays level completion, unlock notifications, failure diagnostics,
 * score breakdown, and keyboard/mouse actions to advance, retry, or return to TitleScene.
 */
export class ResultScene extends Phaser.Scene {
  constructor() {
    super(SCENE_KEYS.RESULT);
    this.mira = null;
  }

  create(data = {}) {
    const snapshot = data.snapshot;
    if (!snapshot) {
      this.scene.start(SCENE_KEYS.TITLE);
      return;
    }

    const { WIDTH, HEIGHT } = GAME_DIMENSIONS;
    const isComplete = snapshot.outcome === 'complete';
    const currentLevel = LEVEL_DEFINITIONS.find((lvl) => lvl.id === snapshot.levelId);
    const nextLevel = isComplete
      ? LEVEL_DEFINITIONS.find((lvl) => lvl.id === snapshot.levelId + 1)
      : null;
    const hasNextLevel = Boolean(nextLevel);
    const bestScore = progressionState.getBestScore(snapshot.levelId);

    this.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, PALETTE_NUM.MIDNIGHT_NAVY);

    const grid = this.add.graphics();
    grid.lineStyle(1, PALETTE_NUM.STEEL_SLATE, 0.22);
    for (let x = 0; x <= WIDTH; x += 40) {
      grid.lineBetween(x, 0, x, HEIGHT);
    }
    for (let y = 0; y <= HEIGHT; y += 40) {
      grid.lineBetween(0, y, WIDTH, y);
    }

    const accentColor = isComplete ? PALETTE_HEX.ELECTRIC_CYAN : PALETTE_HEX.CORAL_ALERT;
    const accentNum = isComplete ? PALETTE_NUM.ELECTRIC_CYAN : PALETTE_NUM.CORAL_ALERT;

    this.add
      .rectangle(WIDTH / 2, HEIGHT / 2, WIDTH - 96, HEIGHT - 84, PALETTE_NUM.DEEP_PANEL, 0.96)
      .setStrokeStyle(2.5, accentNum);

    this.add
      .text(WIDTH / 2, 90, `${snapshot.levelCode} // ${snapshot.levelName.toUpperCase()}`, {
        fontFamily: 'Consolas, monospace',
        fontSize: '15px',
        color: PALETTE_HEX.LAVENDER
      })
      .setOrigin(0.5);

    this.add
      .text(
        WIDTH / 2,
        136,
        isComplete ? 'CALIBRATION COMPLETE!' : 'CALIBRATION FAILED',
        {
          fontFamily: 'Segoe UI, sans-serif',
          fontSize: '44px',
          fontStyle: 'bold',
          color: accentColor
        }
      )
      .setOrigin(0.5);

    if (!isComplete) {
      const timeLimit = currentLevel?.timeLimitSeconds ?? 120;
      const reasonText =
        snapshot.failureReason === 'TIME_EXPIRED'
          ? `${timeLimit}-Second Countdown Expired Before Target Quota Was Reached`
          : 'Workshop Integrity Overloaded From Repeated String-Tension Collisions';
      this.add
        .text(WIDTH / 2, 180, reasonText, {
          fontFamily: 'Segoe UI, sans-serif',
          fontSize: '15px',
          color: PALETTE_HEX.WARM_GOLD
        })
        .setOrigin(0.5);
    } else {
      const bannerParts = [];
      if (snapshot.collisions === 0) {
        bannerParts.push(
          `★ COLLISION-FREE MASTERWORK (+${SIMULATION_RULES.COLLISION_FREE_BONUS} BONUS)`
        );
      }
      if (hasNextLevel) {
        bannerParts.push(`${nextLevel.code} UNLOCKED!`);
      }
      if (bannerParts.length > 0) {
        this.add
          .text(WIDTH / 2, 180, bannerParts.join('  •  '), {
            fontFamily: 'Consolas, monospace',
            fontSize: '15px',
            fontStyle: 'bold',
            color: PALETTE_HEX.WARM_GOLD
          })
          .setOrigin(0.5);
      }
    }

    // MIRA feedback card
    this.mira = new MiraAssistant(
      this,
      340,
      354,
      488,
      274,
      isComplete ? MIRA_EXPRESSIONS.HAPPY : MIRA_EXPRESSIONS.ALERT,
      snapshot.miraMessage
    );

    // Score breakdown card
    this.add
      .rectangle(896, 354, 560, 274, PALETTE_NUM.MIDNIGHT_NAVY, 0.94)
      .setStrokeStyle(2, PALETTE_NUM.WARM_GOLD);

    this.add.text(648, 240, 'PERFORMANCE REPORT', {
      fontFamily: 'Segoe UI, sans-serif',
      fontSize: '14px',
      fontStyle: 'bold',
      color: PALETTE_HEX.WARM_GOLD
    });

    const lines = [
      `Target Resistance       : ${snapshot.targetOhms} Ω (Final: ${snapshot.coilResistanceOhms} Ω)`,
      `Calibrated Soundboards  : ${snapshot.calibratedDeliveries} / ${snapshot.targetDeliveries}`,
      `Safe Clearances         : ${snapshot.safeClearances ?? 0}`,
      `Collisions Recorded     : ${snapshot.collisions}`,
      `Remaining Time          : ${Math.ceil(snapshot.timeRemainingSeconds)} s`,
      `Time Bonus              : +${snapshot.timeBonus}`,
      `Collision-Free Bonus    : +${snapshot.collisionFreeBonus}`,
      `BEST SCORE (${snapshot.levelCode})     : ${bestScore}`,
      `TOTAL SCORE             : ${snapshot.score}`
    ];

    lines.forEach((line, index) => {
      const isTotal = index === lines.length - 1;
      const isBest = index === lines.length - 2;
      this.add.text(648, 266 + index * 24, line, {
        fontFamily: 'Consolas, monospace',
        fontSize: isTotal ? '17px' : '14px',
        fontStyle: isTotal || isBest ? 'bold' : 'normal',
        color: isTotal
          ? PALETTE_HEX.ELECTRIC_CYAN
          : isBest
            ? PALETTE_HEX.WARM_GOLD
            : PALETTE_HEX.PURE_WHITE
      });
    });

    const actions = [];
    if (hasNextLevel) {
      actions.push({
        label: `NEXT LEVEL (${nextLevel.code}) [ENTER]`,
        fill: PALETTE_NUM.ELECTRIC_CYAN,
        text: PALETTE_HEX.MIDNIGHT_NAVY,
        onClick: () => {
          soundManager.unlock();
          this.scene.start(SCENE_KEYS.WORKSHOP, { levelId: nextLevel.id });
        }
      });
    }

    actions.push({
      label: isComplete ? 'REPLAY LEVEL [R]' : 'RETRY LEVEL [R / ENTER]',
      fill: PALETTE_NUM.WARM_GOLD,
      text: PALETTE_HEX.MIDNIGHT_NAVY,
      onClick: () => {
        soundManager.unlock();
        this.scene.start(SCENE_KEYS.WORKSHOP, { levelId: snapshot.levelId });
      }
    });

    actions.push({
      label: 'TITLE SCREEN [ESC]',
      fill: PALETTE_NUM.MIDNIGHT_NAVY,
      text: PALETTE_HEX.PURE_WHITE,
      onClick: () => this.scene.start(SCENE_KEYS.TITLE)
    });

    const spacing = 274;
    const startX = WIDTH / 2 - ((actions.length - 1) * spacing) / 2;
    actions.forEach((action, idx) => {
      this.createButton(
        startX + idx * spacing,
        566,
        246,
        50,
        action.label,
        action.fill,
        action.text,
        action.onClick
      );
    });

    const advanceOrRetry = () => {
      soundManager.unlock();
      if (hasNextLevel) {
        this.scene.start(SCENE_KEYS.WORKSHOP, { levelId: nextLevel.id });
      } else {
        this.scene.start(SCENE_KEYS.WORKSHOP, { levelId: snapshot.levelId });
      }
    };

    this.input.keyboard.addCapture(['ENTER', 'SPACE', 'R', 'ESC']);
    this.input.keyboard.once('keydown-ENTER', advanceOrRetry);
    this.input.keyboard.once('keydown-SPACE', advanceOrRetry);
    this.input.keyboard.once('keydown-R', () => {
      soundManager.unlock();
      this.scene.start(SCENE_KEYS.WORKSHOP, { levelId: snapshot.levelId });
    });
    this.input.keyboard.once('keydown-ESC', () => {
      this.scene.start(SCENE_KEYS.TITLE);
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      if (this.mira) {
        this.mira.destroy();
        this.mira = null;
      }
    });
  }

  createButton(x, y, width, height, text, fillColor, textColor, onClick) {
    const bg = this.add
      .rectangle(x, y, width, height, fillColor, 1)
      .setStrokeStyle(2, PALETTE_NUM.PURE_WHITE)
      .setInteractive({ useHandCursor: true });

    const label = this.add
      .text(x, y, text, {
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: '14px',
        fontStyle: 'bold',
        color: textColor
      })
      .setOrigin(0.5);

    bg.on('pointerover', () => {
      bg.setStrokeStyle(2.5, PALETTE_NUM.ELECTRIC_CYAN);
      bg.setScale(1.02);
      label.setScale(1.02);
    });
    bg.on('pointerout', () => {
      bg.setStrokeStyle(2, PALETTE_NUM.PURE_WHITE);
      bg.setScale(1);
      label.setScale(1);
    });
    bg.on('pointerdown', onClick);
  }
}
