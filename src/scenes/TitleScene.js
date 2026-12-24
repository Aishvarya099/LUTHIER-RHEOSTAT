import Phaser from 'phaser';
import { TEXTURE_KEYS } from '../assets/assetManifest.js';
import {
  GAME_DIMENSIONS,
  LEVEL_DEFINITIONS,
  SCENE_KEYS
} from '../config/constants.js';
import { PALETTE_HEX, PALETTE_NUM } from '../config/palette.js';
import { progressionState } from '../game/state/ProgressionState.js';
import { soundManager } from '../utils/SoundManager.js';

/**
 * TitleScene introduces G1605: LUTHIER RHEOSTAT, displays level unlock progression,
 * and lets the player select an unlocked level before entering WorkshopScene.
 */
export class TitleScene extends Phaser.Scene {
  constructor() {
    super(SCENE_KEYS.TITLE);
    this.selectedLevelId = 1;
    this.levelCards = new Map();
    this.statusNotice = null;
  }

  create() {
    const { WIDTH, HEIGHT } = GAME_DIMENSIONS;
    this.selectedLevelId = 1;
    this.isEntering = false;

    this.drawBlueprintBackdrop(WIDTH, HEIGHT);

    this.add
      .text(WIDTH / 2, 86, 'ENGINEERING SIMULATION // PROJECT G1605', {
        fontFamily: 'Consolas, monospace',
        fontSize: '15px',
        color: PALETTE_HEX.ELECTRIC_CYAN,
        letterSpacing: 3
      })
      .setOrigin(0.5);

    this.add
      .text(WIDTH / 2, 140, 'LUTHIER RHEOSTAT', {
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: '56px',
        fontStyle: 'bold',
        color: PALETTE_HEX.PURE_WHITE
      })
      .setOrigin(0.5);

    this.add
      .text(
        WIDTH / 2,
        194,
        'Soundboard-Fret Calibration  •  Coil Resistance  •  Collision Prevention',
        {
          fontFamily: 'Segoe UI, sans-serif',
          fontSize: '17px',
          color: PALETTE_HEX.LAVENDER
        }
      )
      .setOrigin(0.5);

    const soundboardImg = this.add
      .image(WIDTH / 2 - 154, 306, TEXTURE_KEYS.SOUNDBOARD_BODY)
      .setScale(0.76)
      .setAngle(-4);

    const coilImg = this.add
      .image(WIDTH / 2 + 164, 306, TEXTURE_KEYS.RHEOSTAT_COIL)
      .setScale(1.06);

    this.tweens.add({
      targets: soundboardImg,
      y: 300,
      duration: 2100,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });
    this.tweens.add({
      targets: coilImg,
      y: 312,
      duration: 2100,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    this.buildLevelSelector(WIDTH / 2, 448);

    this.statusNotice = this.add
      .text(WIDTH / 2, 524, '', {
        fontFamily: 'Consolas, monospace',
        fontSize: '13px',
        color: PALETTE_HEX.CORAL_ALERT
      })
      .setOrigin(0.5);

    this.buildEnterWorkshopButton(WIDTH / 2, 584);

    this.add
      .text(
        WIDTH / 2,
        658,
        'Keys: [1 / 2] or [← / →] Choose Level   •   [ENTER / SPACE] Enter Workshop',
        {
          fontFamily: 'Consolas, monospace',
          fontSize: '13px',
          color: PALETTE_HEX.WARM_GOLD
        }
      )
      .setOrigin(0.5);

    this.input.keyboard.addCapture(['SPACE', 'ENTER', 'LEFT', 'RIGHT']);
    this.input.keyboard.on('keydown-LEFT', () => this.selectLevel(1));
    this.input.keyboard.on('keydown-RIGHT', () => this.selectLevel(2));
    this.input.keyboard.on('keydown-ONE', () => this.selectLevel(1));
    this.input.keyboard.on('keydown-TWO', () => this.selectLevel(2));
    this.input.keyboard.on('keydown-ENTER', () => this.openWorkshop());
    this.input.keyboard.on('keydown-SPACE', () => this.openWorkshop());
    this.input.keyboard.on('keydown-M', () => soundManager.toggleMute());
  }

  drawBlueprintBackdrop(width, height) {
    this.add.rectangle(width / 2, height / 2, width, height, PALETTE_NUM.MIDNIGHT_NAVY);

    const grid = this.add.graphics();
    grid.lineStyle(1, PALETTE_NUM.STEEL_SLATE, 0.24);
    for (let x = 0; x <= width; x += 40) {
      grid.lineBetween(x, 0, x, height);
    }
    for (let y = 0; y <= height; y += 40) {
      grid.lineBetween(0, y, width, y);
    }

    grid.lineStyle(2, PALETTE_NUM.ELECTRIC_CYAN, 0.6);
    grid.strokeRoundedRect(26, 26, width - 52, height - 52, 16);
  }

  buildLevelSelector(centerX, y) {
    this.levelCards.clear();

    LEVEL_DEFINITIONS.forEach((level, index) => {
      const unlocked = progressionState.isLevelUnlocked(level.id);
      const completed = progressionState.isLevelCompleted(level.id);
      const bestScore = progressionState.getBestScore(level.id);

      const cardX = centerX + (index === 0 ? -204 : 204);
      const cardBg = this.add
        .rectangle(cardX, y, 376, 110, PALETTE_NUM.DEEP_PANEL, unlocked ? 0.96 : 0.65)
        .setStrokeStyle(2, PALETTE_NUM.STEEL_SLATE)
        .setInteractive({ useHandCursor: true });

      const statusBadge = unlocked
        ? completed
          ? `CLEARED • BEST ${bestScore}`
          : 'UNLOCKED'
        : `LOCKED (CLEAR LV-${String(level.id - 1).padStart(2, '0')})`;

      const title = this.add
        .text(cardX - 166, y - 32, `${level.code} // ${level.name}`, {
          fontFamily: 'Segoe UI, sans-serif',
          fontSize: '16px',
          fontStyle: 'bold',
          color: unlocked ? PALETTE_HEX.PURE_WHITE : PALETTE_HEX.STEEL_SLATE
        })
        .setOrigin(0, 0.5);

      const targetLine = this.add
        .text(
          cardX - 166,
          y - 3,
          `Target: ${level.targetOhms} Ω   |   Goal: ${level.targetDeliveries} Soundboards`,
          {
            fontFamily: 'Consolas, monospace',
            fontSize: '13px',
            color: unlocked ? PALETTE_HEX.WARM_GOLD : PALETTE_HEX.STEEL_SLATE
          }
        )
        .setOrigin(0, 0.5);

      const roomLine = this.add
        .text(
          cardX - 166,
          y + 22,
          `Room: ${level.defaultRoomState.replace('_', '-')}   |   ${statusBadge}`,
          {
            fontFamily: 'Consolas, monospace',
            fontSize: '11.5px',
            color: unlocked ? PALETTE_HEX.LAVENDER : PALETTE_HEX.CORAL_ALERT
          }
        )
        .setOrigin(0, 0.5);

      cardBg.on('pointerdown', () => {
        soundManager.unlock();
        this.selectLevel(level.id);
      });

      this.levelCards.set(level.id, { cardBg, title, targetLine, roomLine, unlocked });
    });

    this.refreshLevelCards();
  }

  selectLevel(levelId) {
    const levelDef = LEVEL_DEFINITIONS.find((entry) => entry.id === levelId);
    if (!levelDef) {
      return;
    }
    if (!progressionState.isLevelUnlocked(levelId)) {
      soundManager.playCollision();
      const prevLevel = LEVEL_DEFINITIONS.find((entry) => entry.id === levelId - 1);
      const prereqLabel = prevLevel
        ? `${prevLevel.code} (${prevLevel.targetOhms} Ω)`
        : 'the previous level';
      this.statusNotice.setText(
        `${levelDef.code} is locked! Complete ${prereqLabel} first to unlock ${levelDef.name}.`
      );
      const lockedCard = this.levelCards.get(levelId);
      if (lockedCard) {
        this.tweens.add({
          targets: lockedCard.cardBg,
          scaleX: 0.98,
          scaleY: 0.98,
          duration: 80,
          yoyo: true
        });
      }
      return;
    }

    this.statusNotice.setText('');
    this.selectedLevelId = levelId;
    soundManager.playRheostatAdjust(levelDef.targetOhms, true);
    this.refreshLevelCards();
  }

  refreshLevelCards() {
    this.levelCards.forEach(({ cardBg, title, unlocked }, levelId) => {
      const selected = levelId === this.selectedLevelId;
      cardBg.setStrokeStyle(
        selected ? 3 : 2,
        selected
          ? PALETTE_NUM.ELECTRIC_CYAN
          : unlocked
            ? PALETTE_NUM.STEEL_SLATE
            : PALETTE_NUM.CORAL_ALERT
      );
      title.setColor(
        selected
          ? PALETTE_HEX.ELECTRIC_CYAN
          : unlocked
            ? PALETTE_HEX.PURE_WHITE
            : PALETTE_HEX.STEEL_SLATE
      );
    });
  }

  buildEnterWorkshopButton(x, y) {
    const btnBg = this.add
      .rectangle(x, y, 310, 58, PALETTE_NUM.ELECTRIC_CYAN, 1)
      .setStrokeStyle(2.5, PALETTE_NUM.PURE_WHITE)
      .setInteractive({ useHandCursor: true });

    const btnLabel = this.add
      .text(x, y, 'ENTER WORKSHOP', {
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: '19px',
        fontStyle: 'bold',
        color: PALETTE_HEX.MIDNIGHT_NAVY
      })
      .setOrigin(0.5);

    btnBg.on('pointerover', () => {
      btnBg.setFillStyle(PALETTE_NUM.WARM_GOLD, 1);
      btnBg.setScale(1.02);
      btnLabel.setScale(1.02);
    });

    btnBg.on('pointerout', () => {
      btnBg.setFillStyle(PALETTE_NUM.ELECTRIC_CYAN, 1);
      btnBg.setScale(1);
      btnLabel.setScale(1);
    });

    btnBg.on('pointerdown', () => {
      soundManager.unlock();
      this.openWorkshop();
    });
  }

  openWorkshop() {
    if (this.isEntering) {
      return;
    }
    this.isEntering = true;
    soundManager.unlock();
    soundManager.playCalibrationLock();
    this.scene.start(SCENE_KEYS.WORKSHOP, { levelId: this.selectedLevelId });
  }
}
