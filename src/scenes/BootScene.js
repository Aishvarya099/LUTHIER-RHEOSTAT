import Phaser from 'phaser';
import { generateWorkshopTextures } from '../assets/textures/WorkshopTextures.js';
import { GAME_DIMENSIONS, SCENE_KEYS } from '../config/constants.js';
import { PALETTE_HEX, PALETTE_NUM } from '../config/palette.js';

/**
 * BootScene initializes procedural workshop assets and hands off to TitleScene.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENE_KEYS.BOOT);
  }

  preload() {
    const { WIDTH, HEIGHT } = GAME_DIMENSIONS;

    this.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, PALETTE_NUM.MIDNIGHT_NAVY);
    this.add
      .text(WIDTH / 2, HEIGHT / 2 - 18, 'G1605: LUTHIER RHEOSTAT', {
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: '30px',
        fontStyle: 'bold',
        color: PALETTE_HEX.PURE_WHITE
      })
      .setOrigin(0.5);

    this.add
      .text(WIDTH / 2, HEIGHT / 2 + 24, 'Initializing MIRA & workshop calibration bench...', {
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: '15px',
        color: PALETTE_HEX.ELECTRIC_CYAN
      })
      .setOrigin(0.5);
  }

  create() {
    generateWorkshopTextures(this);
    this.scene.start(SCENE_KEYS.TITLE);
  }
}
