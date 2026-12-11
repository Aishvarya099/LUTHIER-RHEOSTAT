import { PALETTE_NUM } from '../../config/palette.js';
import { TEXTURE_KEYS } from '../assetManifest.js';

/**
 * Generates crisp anime-inspired vector textures for G1605: LUTHIER RHEOSTAT
 * using Midnight Navy, Electric Cyan, Lavender, Warm Gold, and White.
 */
export function generateWorkshopTextures(scene) {
  createSoundboardTexture(scene);
  createRheostatCoilTexture(scene);
  createConveyorCarriageTexture(scene);
  createDissonantNodeTexture(scene);
  createResonanceGateTexture(scene);
}

function createSoundboardTexture(scene) {
  if (scene.textures.exists(TEXTURE_KEYS.SOUNDBOARD_BODY)) {
    return;
  }

  const gfx = scene.make.graphics({ x: 0, y: 0, add: false });

  gfx.fillStyle(PALETTE_NUM.WARM_GOLD, 0.25);
  gfx.fillRoundedRect(10, 14, 300, 144, 46);

  gfx.fillStyle(PALETTE_NUM.DEEP_PANEL, 1);
  gfx.fillRoundedRect(16, 20, 288, 132, 42);
  gfx.lineStyle(3, PALETTE_NUM.WARM_GOLD, 1);
  gfx.strokeRoundedRect(16, 20, 288, 132, 42);

  // Inner acoustic highlight ring
  gfx.lineStyle(1.5, PALETTE_NUM.LAVENDER, 0.7);
  gfx.strokeRoundedRect(26, 30, 268, 112, 34);

  // Rosette soundhole
  gfx.fillStyle(PALETTE_NUM.MIDNIGHT_NAVY, 1);
  gfx.fillCircle(120, 86, 31);
  gfx.lineStyle(3, PALETTE_NUM.ELECTRIC_CYAN, 1);
  gfx.strokeCircle(120, 86, 36);
  gfx.lineStyle(2, PALETTE_NUM.PURE_WHITE, 0.9);
  gfx.strokeCircle(120, 86, 42);

  // Fret calibration inlays
  for (let i = 0; i < 6; i += 1) {
    const x = 184 + i * 18;
    gfx.fillStyle(PALETTE_NUM.PURE_WHITE, 0.95);
    gfx.fillRect(x, 42, 3, 88);
    gfx.fillStyle(PALETTE_NUM.ELECTRIC_CYAN, 1);
    gfx.fillCircle(x + 1.5, 86, 4);
  }

  // Bridge saddle
  gfx.fillStyle(PALETTE_NUM.WARM_GOLD, 1);
  gfx.fillRoundedRect(46, 52, 16, 68, 4);
  gfx.lineStyle(1.5, PALETTE_NUM.PURE_WHITE, 0.9);
  gfx.strokeRoundedRect(46, 52, 16, 68, 4);

  gfx.generateTexture(TEXTURE_KEYS.SOUNDBOARD_BODY, 320, 172);
  gfx.destroy();
}

function createRheostatCoilTexture(scene) {
  if (scene.textures.exists(TEXTURE_KEYS.RHEOSTAT_COIL)) {
    return;
  }

  const gfx = scene.make.graphics({ x: 0, y: 0, add: false });

  // End mounting brackets
  gfx.fillStyle(PALETTE_NUM.DEEP_PANEL, 1);
  gfx.fillRoundedRect(4, 14, 18, 64, 5);
  gfx.fillRoundedRect(166, 14, 18, 64, 5);
  gfx.lineStyle(2, PALETTE_NUM.ELECTRIC_CYAN, 0.9);
  gfx.strokeRoundedRect(4, 14, 18, 64, 5);
  gfx.strokeRoundedRect(166, 14, 18, 64, 5);

  // Copper/gold coil windings
  for (let i = 0; i < 11; i += 1) {
    const x = 26 + i * 12.5;
    gfx.fillStyle(PALETTE_NUM.WARM_GOLD, 0.9);
    gfx.fillRoundedRect(x, 20, 9, 52, 4);
    gfx.fillStyle(PALETTE_NUM.PURE_WHITE, 0.7);
    gfx.fillRect(x + 2, 24, 2, 18);
  }

  // Top wiper guide rail
  gfx.fillStyle(PALETTE_NUM.LAVENDER, 1);
  gfx.fillRoundedRect(18, 8, 152, 8, 4);

  gfx.generateTexture(TEXTURE_KEYS.RHEOSTAT_COIL, 188, 92);
  gfx.destroy();
}

function createConveyorCarriageTexture(scene) {
  if (scene.textures.exists(TEXTURE_KEYS.CONVEYOR_CARRIAGE)) {
    return;
  }

  const gfx = scene.make.graphics({ x: 0, y: 0, add: false });

  // Soundboard-fret carriage chassis
  gfx.fillStyle(PALETTE_NUM.DEEP_PANEL, 1);
  gfx.fillRoundedRect(4, 8, 72, 34, 8);
  gfx.lineStyle(2, PALETTE_NUM.ELECTRIC_CYAN, 1);
  gfx.strokeRoundedRect(4, 8, 72, 34, 8);

  // Mini soundboard inlay on top
  gfx.fillStyle(PALETTE_NUM.WARM_GOLD, 1);
  gfx.fillRoundedRect(14, 13, 52, 14, 5);
  gfx.fillStyle(PALETTE_NUM.MIDNIGHT_NAVY, 1);
  gfx.fillCircle(28, 20, 4);

  // Fret lines
  gfx.fillStyle(PALETTE_NUM.PURE_WHITE, 0.9);
  gfx.fillRect(42, 15, 2, 10);
  gfx.fillRect(48, 15, 2, 10);
  gfx.fillRect(54, 15, 2, 10);

  // Conveyor rollers
  gfx.fillStyle(PALETTE_NUM.ELECTRIC_CYAN, 1);
  gfx.fillCircle(19, 39, 6);
  gfx.fillCircle(61, 39, 6);
  gfx.fillStyle(PALETTE_NUM.PURE_WHITE, 1);
  gfx.fillCircle(19, 39, 2);
  gfx.fillCircle(61, 39, 2);

  gfx.generateTexture(TEXTURE_KEYS.CONVEYOR_CARRIAGE, 80, 48);
  gfx.destroy();
}

function createDissonantNodeTexture(scene) {
  if (scene.textures.exists(TEXTURE_KEYS.DISSONANT_NODE)) {
    return;
  }

  const gfx = scene.make.graphics({ x: 0, y: 0, add: false });

  // Outer lavender-crimson resonance aura
  gfx.fillStyle(PALETTE_NUM.LAVENDER, 0.3);
  gfx.fillCircle(28, 28, 24);

  // Dissonant tension coil core
  gfx.fillStyle(PALETTE_NUM.CORAL_ALERT, 1);
  gfx.fillCircle(28, 28, 14);
  gfx.lineStyle(2.5, PALETTE_NUM.PURE_WHITE, 1);
  gfx.strokeCircle(28, 28, 14);

  // Tension crossbars
  gfx.lineStyle(2, PALETTE_NUM.WARM_GOLD, 1);
  gfx.lineBetween(10, 28, 46, 28);
  gfx.lineBetween(28, 10, 28, 46);

  gfx.generateTexture(TEXTURE_KEYS.DISSONANT_NODE, 56, 56);
  gfx.destroy();
}

function createResonanceGateTexture(scene) {
  if (scene.textures.exists(TEXTURE_KEYS.RESONANCE_GATE)) {
    return;
  }

  const gfx = scene.make.graphics({ x: 0, y: 0, add: false });
  gfx.fillStyle(PALETTE_NUM.ELECTRIC_CYAN, 0.14);
  gfx.fillRoundedRect(2, 2, 116, 116, 10);
  gfx.lineStyle(2.5, PALETTE_NUM.ELECTRIC_CYAN, 0.9);
  gfx.strokeRoundedRect(2, 2, 116, 116, 10);
  gfx.generateTexture(TEXTURE_KEYS.RESONANCE_GATE, 120, 120);
  gfx.destroy();
}
