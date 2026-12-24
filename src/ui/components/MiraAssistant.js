import { GAME_EVENTS, MIRA_EXPRESSIONS } from '../../config/constants.js';
import { PALETTE_HEX, PALETTE_NUM } from '../../config/palette.js';
import { eventBus } from '../../utils/eventBus.js';

const EXPRESSION_BADGES = Object.freeze({
  [MIRA_EXPRESSIONS.NEUTRAL]: {
    label: 'FOCUSED',
    color: PALETTE_HEX.ELECTRIC_CYAN,
    num: PALETTE_NUM.ELECTRIC_CYAN
  },
  [MIRA_EXPRESSIONS.HAPPY]: {
    label: 'CALIBRATED',
    color: PALETTE_HEX.WARM_GOLD,
    num: PALETTE_NUM.WARM_GOLD
  },
  [MIRA_EXPRESSIONS.ALERT]: {
    label: 'ALERT!',
    color: PALETTE_HEX.CORAL_ALERT,
    num: PALETTE_NUM.CORAL_ALERT
  },
  [MIRA_EXPRESSIONS.EXPLAINING]: {
    label: 'GUIDING',
    color: PALETTE_HEX.LAVENDER,
    num: PALETTE_NUM.LAVENDER
  }
});

/**
 * Animated anime-style female engineering assistant (MIRA).
 * Renders an articulated procedural portrait with blinking, idle breathing,
 * reactive facial expressions, and live workshop guidance.
 */
export class MiraAssistant {
  constructor(scene, x, y, width, height, initialExpression, initialMessage) {
    this.scene = scene;
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
    this.currentExpression = initialExpression ?? MIRA_EXPRESSIONS.EXPLAINING;
    this.isBlinking = false;
    this.isDestroyed = false;
    this.blinkResetEvent = null;
    this.elements = [];

    this.buildPanelFrame();
    this.buildPortraitRig();
    this.buildSpeechPanel();
    this.setDialogue(this.currentExpression, initialMessage);
    this.startIdleAnimations();

    this.unsubscribe = eventBus.on(GAME_EVENTS.MIRA_UPDATED, ({ expression, message }) => {
      this.setDialogue(expression, message);
    });
  }

  buildPanelFrame() {
    const bg = this.scene.add
      .rectangle(this.x, this.y, this.width, this.height, PALETTE_NUM.DEEP_PANEL, 0.94)
      .setStrokeStyle(2, PALETTE_NUM.LAVENDER);

    const headerStrip = this.scene.add
      .rectangle(this.x, this.y - this.height / 2 + 18, this.width - 4, 32, PALETTE_NUM.MIDNIGHT_NAVY, 0.95);

    const nameTag = this.scene.add
      .text(this.x - this.width / 2 + 16, this.y - this.height / 2 + 18, 'MIRA // CHIEF ACOUSTIC ENGINEER', {
        fontFamily: 'Segoe UI, sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: PALETTE_HEX.ELECTRIC_CYAN
      })
      .setOrigin(0, 0.5);

    this.statusBadgeBg = this.scene.add
      .rectangle(this.x + this.width / 2 - 62, this.y - this.height / 2 + 18, 98, 22, PALETTE_NUM.DEEP_PANEL, 1)
      .setStrokeStyle(1.5, PALETTE_NUM.LAVENDER);

    this.statusBadgeText = this.scene.add
      .text(this.x + this.width / 2 - 62, this.y - this.height / 2 + 18, 'GUIDING', {
        fontFamily: 'Consolas, monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: PALETTE_HEX.LAVENDER
      })
      .setOrigin(0.5);

    this.elements.push(bg, headerStrip, nameTag, this.statusBadgeBg, this.statusBadgeText);
  }

  buildPortraitRig() {
    const portraitX = this.x - this.width / 2 + 96;
    const portraitY = this.y + 16;

    this.portraitBackdrop = this.scene.add
      .rectangle(portraitX, portraitY, 152, 206, PALETTE_NUM.MIDNIGHT_NAVY, 0.95)
      .setStrokeStyle(2, PALETTE_NUM.ELECTRIC_CYAN);

    this.auraRing = this.scene.add
      .circle(portraitX, portraitY - 12, 58, PALETTE_NUM.LAVENDER, 0.14)
      .setStrokeStyle(1.5, PALETTE_NUM.ELECTRIC_CYAN, 0.45);

    this.rigContainer = this.scene.add.container(portraitX, portraitY + 6);

    // Back twin-tail hair silhouettes (anime lavender)
    const staticGfx = this.scene.add.graphics();
    // Hair back volume & twin-tails
    staticGfx.fillStyle(PALETTE_NUM.LAVENDER, 1);
    staticGfx.fillEllipse(-38, 12, 26, 78);
    staticGfx.fillEllipse(38, 12, 26, 78);
    staticGfx.fillCircle(0, -24, 42);

    // Engineering jacket & gold trim
    staticGfx.fillStyle(PALETTE_NUM.MIDNIGHT_NAVY, 1);
    staticGfx.fillRoundedRect(-44, 24, 88, 66, 18);
    staticGfx.lineStyle(2.5, PALETTE_NUM.ELECTRIC_CYAN, 1);
    staticGfx.strokeRoundedRect(-44, 24, 88, 66, 18);

    // Collar & gold acoustic tie-pin
    staticGfx.fillStyle(PALETTE_NUM.PURE_WHITE, 1);
    staticGfx.fillTriangle(-14, 24, 14, 24, 0, 44);
    staticGfx.fillStyle(PALETTE_NUM.WARM_GOLD, 1);
    staticGfx.fillCircle(0, 36, 5);

    // Neck & anime face silhouette
    staticGfx.fillStyle(0xffe4d6, 1);
    staticGfx.fillRoundedRect(-8, 14, 16, 16, 5);
    staticGfx.fillEllipse(0, -14, 62, 66);
    staticGfx.lineStyle(1.5, PALETTE_NUM.MIDNIGHT_NAVY, 0.35);
    staticGfx.strokeEllipse(0, -14, 62, 66);

    // Front anime bangs + cyan hairpin + headset visor
    staticGfx.fillStyle(PALETTE_NUM.LAVENDER, 1);
    staticGfx.fillTriangle(-34, -26, -12, -48, -6, -16);
    staticGfx.fillTriangle(-14, -46, 8, -48, 0, -14);
    staticGfx.fillTriangle(4, -48, 34, -26, 12, -16);
    staticGfx.fillEllipse(0, -40, 68, 28);

    // Cyan acoustic hairpin & comms earpieces
    staticGfx.fillStyle(PALETTE_NUM.ELECTRIC_CYAN, 1);
    staticGfx.fillRoundedRect(14, -36, 16, 6, 3);
    staticGfx.fillCircle(-34, -10, 8);
    staticGfx.fillCircle(34, -10, 8);
    staticGfx.fillStyle(PALETTE_NUM.WARM_GOLD, 1);
    staticGfx.fillCircle(-34, -10, 4);
    staticGfx.fillCircle(34, -10, 4);

    this.faceOverlayGfx = this.scene.add.graphics();
    this.rigContainer.add([staticGfx, this.faceOverlayGfx]);

    this.elements.push(this.portraitBackdrop, this.auraRing, this.rigContainer);
  }

  buildSpeechPanel() {
    const boxX = this.x + 88;
    const boxY = this.y + 4;

    const bubbleBg = this.scene.add
      .rectangle(boxX, boxY, 272, 160, PALETTE_NUM.MIDNIGHT_NAVY, 0.9)
      .setStrokeStyle(1.5, PALETTE_NUM.STEEL_SLATE);

    this.speechText = this.scene.add.text(boxX - 122, boxY - 64, '', {
      fontFamily: 'Segoe UI, sans-serif',
      fontSize: '14px',
      lineSpacing: 5,
      color: PALETTE_HEX.PURE_WHITE,
      wordWrap: { width: 244 }
    });

    const controlsHint = this.scene.add.text(
      boxX - 122,
      this.y + 98,
      'KEYS: [A/D] ±1Ω • [Q/E] ±5Ω • [SPACE] Lift • [F] Mode • [M] Mute',
      {
        fontFamily: 'Consolas, monospace',
        fontSize: '10.5px',
        color: PALETTE_HEX.WARM_GOLD,
        wordWrap: { width: 264 }
      }
    );

    this.elements.push(bubbleBg, this.speechText, controlsHint);
  }

  drawFace() {
    const g = this.faceOverlayGfx;
    g.clear();

    const expr = this.currentExpression;

    // Soft anime cheek blush
    g.fillStyle(
      expr === MIRA_EXPRESSIONS.ALERT ? PALETTE_NUM.CORAL_ALERT : PALETTE_NUM.WARM_GOLD,
      expr === MIRA_EXPRESSIONS.HAPPY ? 0.38 : 0.18
    );
    g.fillEllipse(-17, -4, 12, 6);
    g.fillEllipse(17, -4, 12, 6);

    // Eyes
    if (this.isBlinking) {
      g.lineStyle(2.5, PALETTE_NUM.MIDNIGHT_NAVY, 1);
      g.lineBetween(-20, -14, -8, -14);
      g.lineBetween(8, -14, 20, -14);
    } else if (expr === MIRA_EXPRESSIONS.HAPPY) {
      // Happy curved anime eyes (^ ^)
      g.lineStyle(3, PALETTE_NUM.MIDNIGHT_NAVY, 1);
      g.beginPath();
      g.arc(-14, -12, 7, Math.PI, 0, false);
      g.strokePath();
      g.beginPath();
      g.arc(14, -12, 7, Math.PI, 0, false);
      g.strokePath();

      // Sparkle star beside face
      g.fillStyle(PALETTE_NUM.WARM_GOLD, 1);
      g.fillCircle(28, -28, 3);
      g.fillStyle(PALETTE_NUM.ELECTRIC_CYAN, 1);
      g.fillCircle(-28, -24, 2.5);
    } else {
      const eyeHeight = expr === MIRA_EXPRESSIONS.ALERT ? 13 : 11;
      const irisColor =
        expr === MIRA_EXPRESSIONS.ALERT
          ? PALETTE_NUM.CORAL_ALERT
          : PALETTE_NUM.ELECTRIC_CYAN;

      [-14, 14].forEach((ex) => {
        // Sclera
        g.fillStyle(PALETTE_NUM.PURE_WHITE, 1);
        g.fillEllipse(ex, -14, 13, eyeHeight);
        // Iris
        g.fillStyle(irisColor, 1);
        g.fillCircle(ex, -13, expr === MIRA_EXPRESSIONS.ALERT ? 4.2 : 5);
        // Pupil
        g.fillStyle(PALETTE_NUM.MIDNIGHT_NAVY, 1);
        g.fillCircle(ex, -13, expr === MIRA_EXPRESSIONS.ALERT ? 2.1 : 2.7);
        // Anime catchlight
        g.fillStyle(PALETTE_NUM.PURE_WHITE, 1);
        g.fillCircle(ex - 1.8, -15.5, 1.8);
        // Upper lash line
        g.lineStyle(2.4, PALETTE_NUM.MIDNIGHT_NAVY, 1);
        g.lineBetween(ex - 7, -19, ex + 7, -19);
      });
    }

    // Eyebrows
    g.lineStyle(2, PALETTE_NUM.MIDNIGHT_NAVY, 0.9);
    if (expr === MIRA_EXPRESSIONS.ALERT) {
      g.lineBetween(-20, -26, -8, -23);
      g.lineBetween(8, -23, 20, -26);
    } else if (expr === MIRA_EXPRESSIONS.HAPPY) {
      g.lineBetween(-20, -25, -8, -27);
      g.lineBetween(8, -27, 20, -25);
    } else {
      g.lineBetween(-20, -24, -8, -24);
      g.lineBetween(8, -24, 20, -24);
    }

    // Mouth
    g.lineStyle(2.2, PALETTE_NUM.MIDNIGHT_NAVY, 1);
    if (expr === MIRA_EXPRESSIONS.HAPPY) {
      g.fillStyle(PALETTE_NUM.CORAL_ALERT, 0.85);
      g.fillEllipse(0, 4, 10, 7);
    } else if (expr === MIRA_EXPRESSIONS.ALERT) {
      g.strokeCircle(0, 4, 4);
    } else if (expr === MIRA_EXPRESSIONS.EXPLAINING) {
      g.beginPath();
      g.arc(0, 1, 5, 0.15, Math.PI - 0.15, false);
      g.strokePath();
    } else {
      g.lineBetween(-5, 4, 5, 4);
    }
  }

  setDialogue(expression, message) {
    const prevExpression = this.currentExpression;
    this.currentExpression = expression ?? MIRA_EXPRESSIONS.NEUTRAL;
    if (message) {
      this.speechText.setText(message);
    }

    const badge =
      EXPRESSION_BADGES[this.currentExpression] ??
      EXPRESSION_BADGES[MIRA_EXPRESSIONS.NEUTRAL];

    this.statusBadgeText.setText(badge.label);
    this.statusBadgeText.setColor(badge.color);
    this.statusBadgeBg.setStrokeStyle(1.5, badge.num);
    this.portraitBackdrop.setStrokeStyle(2, badge.num);
    this.auraRing.setStrokeStyle(1.5, badge.num, 0.55);

    this.drawFace();

    if (prevExpression !== this.currentExpression && this.rigContainer) {
      this.scene.tweens.add({
        targets: this.rigContainer,
        scaleX: 1.05,
        scaleY: 0.96,
        duration: 90,
        yoyo: true,
        ease: 'Quad.easeOut'
      });
    }
  }

  startIdleAnimations() {
    const baseY = this.rigContainer.y;
    this.bobTween = this.scene.tweens.add({
      targets: this.rigContainer,
      y: baseY - 4,
      duration: 1500,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    this.blinkTimer = this.scene.time.addEvent({
      delay: 3200,
      loop: true,
      callback: () => {
        if (this.isDestroyed || this.currentExpression === MIRA_EXPRESSIONS.HAPPY) {
          return;
        }
        this.isBlinking = true;
        this.drawFace();
        this.blinkResetEvent = this.scene.time.delayedCall(120, () => {
          this.blinkResetEvent = null;
          if (this.isDestroyed || !this.scene || !this.faceOverlayGfx) {
            return;
          }
          this.isBlinking = false;
          this.drawFace();
        });
      }
    });
  }

  destroy() {
    this.isDestroyed = true;
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
    if (this.bobTween) {
      this.bobTween.stop();
      this.bobTween = null;
    }
    if (this.blinkTimer) {
      this.blinkTimer.remove(false);
      this.blinkTimer = null;
    }
    if (this.blinkResetEvent) {
      this.blinkResetEvent.remove(false);
      this.blinkResetEvent = null;
    }
    this.elements.forEach((el) => el.destroy());
    this.elements = [];
  }
}
