import Phaser from 'phaser';
import { BootScene } from '../scenes/BootScene.js';
import { ResultScene } from '../scenes/ResultScene.js';
import { TitleScene } from '../scenes/TitleScene.js';
import { WorkshopScene } from '../scenes/WorkshopScene.js';
import { GAME_DIMENSIONS } from './constants.js';
import { PALETTE_HEX } from './palette.js';

export const gameConfig = {
  type: Phaser.AUTO,
  parent: 'game-container',
  width: GAME_DIMENSIONS.WIDTH,
  height: GAME_DIMENSIONS.HEIGHT,
  backgroundColor: PALETTE_HEX.MIDNIGHT_NAVY,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    autoRound: true
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: 0 },
      debug: false
    }
  },
  scene: [BootScene, TitleScene, WorkshopScene, ResultScene]
};
