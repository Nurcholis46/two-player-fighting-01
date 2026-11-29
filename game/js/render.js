// render.js — everything drawn on the canvas: the dusk arena stage, the two
// fighters with their distinct silhouettes, health bars, timer, round pips,
// hit sparks, banners and the menu / character-select screens.
//
// KALA is drawn wide: broad red torso, oversized gloves, heavy legs. NUSA is
// drawn slim: narrow blue torso, headband with flying tails, a sash and long
// legs. The stage stays dark and plain behind them so the sprites and the
// sparks always read first.

import { ARENA } from './fighter.js';

export const VIEW = { width: 960, height: 540 };

/** Short-lived spark particles for hits and blocks. */
export class Sparks {
  constructor() {
    this.particles = [];
  }

  /** Burst of sparks at (x, y); `blocked` sparks are blue, hits are gold. */
  burst(x, y, blocked, count = 14) {
    const color = blocked ? '#7fe7ff' : '#ffd23f';
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.5 + Math.random() * 4.5;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1,
        life: 10 + Math.random() * 10,
        color,
        size: 2 + Math.random() * 3,
      });
    }
  }

  update() {
    for (const p of this.particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.25;
      p.life -= 1;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  draw(ctx) {
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 12));
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }
}

/** The arena: dusk sky, distant rooftops, ring floor and wall banners. */
export function drawStage(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, '#232a4d');
  sky.addColorStop(0.55, '#3a2f55');
  sky.addColorStop(0.78, '#7a3b4d');
  sky.addColorStop(1, '#2a2138');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Low sun disc behind the ring.
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(480, 330, 92, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 179, 71, 0.25)';
  ctx.beginPath();
  ctx.arc(480, 330, 130, 0, Math.PI * 2);
  ctx.fill();

  // Rooftop silhouettes.
  ctx.fillStyle = '#1b1f36';
  const roofs = [[0, 300, 150, 162], [130, 330, 120, 132], [700, 318, 140, 144], [820, 292, 140, 170], [330, 352, 90, 110], [560, 348, 100, 114]];
  for (const [x, y, w, h] of roofs) ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#ffd23f';
  for (const [x, y] of [[40, 340], [86, 380], [170, 368], [742, 356], [864, 336], [896, 392]]) {
    ctx.fillRect(x, y, 9, 12);
  }

  // Ring floor.
  ctx.fillStyle = '#4a3a5e';
  ctx.fillRect(0, ARENA.groundY, VIEW.width, VIEW.height - ARENA.groundY);
  ctx.fillStyle = '#5d4a78';
  ctx.fillRect(0, ARENA.groundY, VIEW.width, 8);
  ctx.strokeStyle = 'rgba(255, 210, 63, 0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(480, ARENA.groundY + 30, 300, 26, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Corner banners naming the duel.
  drawBannerFlag(ctx, 56, 120, '#e63b2e', 'KALA');
  drawBannerFlag(ctx, 904, 120, '#2470d8', 'NUSA');
}

/** One vertical hanging banner at the arena edge. */
function drawBannerFlag(ctx, x, y, color, text) {
  ctx.fillStyle = color;
  ctx.fillRect(x - 22, y, 44, 150);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(x - 22, y + 130, 44, 20);
  ctx.save();
  ctx.translate(x, y + 78);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, 0, 7);
  ctx.restore();
}

/** Soft ellipse shadow under a fighter, shrinking as they jump. */
function drawShadow(ctx, fighter) {
  const scale = Math.max(0.45, 1 - fighter.y / 260);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(fighter.x, ARENA.groundY + 8, 44 * scale, 9 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Draw one fighter. The pose comes from the fighter's state: arms extend on
 * attacks, the body leans back in hitstun, guards rise when blocking, and a
 * KO'd fighter lies flat on the canvas.
 */
export function drawFighter(ctx, fighter) {
  drawShadow(ctx, fighter);
  const c = fighter.profile.colors;
  const bulky = fighter.profile.id === 'kala';
  const baseY = ARENA.groundY - fighter.y;
  const bob = fighter.state === 'idle' ? Math.sin(fighter.stateFrame * 0.12) * 2.5 : 0;
  const crouchDrop = fighter.crouching ? 34 : 0;
  const flash = fighter.flashFrames > 0;

  ctx.save();
  ctx.translate(fighter.x, baseY);
  ctx.scale(fighter.facing, 1);

  if (fighter.state === 'ko') {
    drawKnockedOutBody(ctx, fighter, c, bulky);
    ctx.restore();
    return;
  }

  const hipY = -62 + crouchDrop + bob;
  const shoulderY = hipY - (bulky ? 52 : 56);
  const headY = shoulderY - 26;
  const lean = fighter.state === 'hitstun' ? -8 : 0;

  // Legs: walk cycle swings them, jumps tuck them, crouch bends them.
  const legSwing = fighter.state === 'walk' ? Math.sin(fighter.walkCycle * 0.55) * 16 : 0;
  const legWidth = bulky ? 15 : 10;
  ctx.fillStyle = c.pants;
  if (!fighter.onGround) {
    drawLimb(ctx, -6, hipY, -16, -22, legWidth);
    drawLimb(ctx, 8, hipY, 20, -30, legWidth);
  } else if (fighter.crouching) {
    drawLimb(ctx, -8, hipY, -26, -6, legWidth);
    drawLimb(ctx, 10, hipY, 30, -6, legWidth);
  } else {
    drawLimb(ctx, -7, hipY, -12 + legSwing, 0, legWidth);
    drawLimb(ctx, 9, hipY, 14 - legSwing, 0, legWidth);
  }
  // Feet.
  ctx.fillStyle = bulky ? '#22263f' : c.skin;
  ctx.fillRect(-18 + legSwing, -5, 16, 5);
  ctx.fillRect(6 - legSwing, -5, 16, 5);

  // Torso.
  ctx.fillStyle = flash ? '#ffffff' : c.main;
  const torsoW = bulky ? 52 : 34;
  roundRect(ctx, -torsoW / 2 + lean, shoulderY, torsoW, hipY - shoulderY + 8, 9);
  ctx.fill();
  ctx.fillStyle = c.dark;
  ctx.fillRect(-torsoW / 2 + lean, hipY - 4, torsoW, 8); // belt line
  if (!bulky) {
    ctx.fillStyle = c.accent; // NUSA's sash
    ctx.save();
    ctx.translate(lean, shoulderY + 6);
    ctx.rotate(0.5);
    ctx.fillRect(-4, 0, 9, 52);
    ctx.restore();
  }

  // Arms by pose.
  drawArms(ctx, fighter, c, bulky, shoulderY, lean, flash);

  // Head.
  ctx.fillStyle = flash ? '#ffffff' : c.skin;
  ctx.beginPath();
  ctx.arc(4 + lean, headY, bulky ? 15 : 13, 0, Math.PI * 2);
  ctx.fill();
  if (bulky) {
    ctx.fillStyle = '#20222e'; // KALA's flat-top hair
    ctx.fillRect(-10 + lean, headY - 16, 28, 9);
  } else {
    ctx.fillStyle = c.main; // NUSA's headband and tails
    ctx.fillRect(-9 + lean, headY - 9, 26, 7);
    ctx.fillRect(-22 + lean, headY - 6, 14, 4);
    ctx.fillRect(-24 + lean, headY - 1, 15, 4);
  }
  // Eye.
  ctx.fillStyle = '#1c1c22';
  ctx.fillRect(10 + lean, headY - 2, 4, 4);

  ctx.restore();
}

/** Arms for each pose: guard, jab, heavy swing, special charge, block. */
function drawArms(ctx, fighter, c, bulky, shoulderY, lean, flash) {
  const armColor = flash ? '#ffffff' : c.skin;
  const glove = bulky ? 13 : 8; // KALA's oversized gloves
  const moveName = fighter.currentMove ? fighter.currentMove.name : '';
  const inAttack = fighter.state === 'attack';

  const hand = (x, y, r) => {
    ctx.fillStyle = bulky ? c.accent : armColor;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };

  if (inAttack && moveName === 'jab') {
    drawLimb(ctx, 10 + lean, shoulderY + 8, 52, shoulderY + 4, bulky ? 12 : 8, armColor);
    hand(58, shoulderY + 4, glove);
    drawLimb(ctx, -8 + lean, shoulderY + 8, 8, shoulderY + 30, bulky ? 12 : 8, armColor);
    hand(10, shoulderY + 32, glove - 2);
  } else if (inAttack && moveName === 'heavy') {
    if (bulky) {
      drawLimb(ctx, 10 + lean, shoulderY + 6, 58, shoulderY - 12, 13, armColor);
      hand(66, shoulderY - 14, glove + 3);
    } else {
      // NUSA's heavy is a long side kick: draw the leg, arms stay guarding.
      drawLimb(ctx, 6 + lean, -62, 74, -86, 10, c.pants);
      ctx.fillStyle = c.skin;
      ctx.fillRect(72, -92, 16, 7);
      drawLimb(ctx, 8 + lean, shoulderY + 8, 20, shoulderY + 28, 8, armColor);
      hand(22, shoulderY + 30, glove);
    }
    drawLimb(ctx, -8 + lean, shoulderY + 8, -16, shoulderY + 30, bulky ? 12 : 8, armColor);
    hand(-17, shoulderY + 32, glove - 2);
  } else if (inAttack && moveName === 'special') {
    drawLimb(ctx, 10 + lean, shoulderY + 10, 44, shoulderY + 14, bulky ? 12 : 8, armColor);
    drawLimb(ctx, -4 + lean, shoulderY + 10, 40, shoulderY + 22, bulky ? 12 : 8, armColor);
    hand(48, shoulderY + 15, glove);
    hand(44, shoulderY + 24, glove - 2);
  } else if (inAttack && moveName === 'crouchHit') {
    drawLimb(ctx, 8 + lean, shoulderY + 16, 46, shoulderY + 30, bulky ? 12 : 8, armColor);
    hand(52, shoulderY + 31, glove);
    drawLimb(ctx, -8 + lean, shoulderY + 12, 4, shoulderY + 34, bulky ? 12 : 8, armColor);
    hand(6, shoulderY + 36, glove - 2);
  } else if (fighter.blocking || fighter.state === 'blockstun') {
    drawLimb(ctx, 8 + lean, shoulderY + 6, 22, shoulderY + 20, bulky ? 12 : 8, armColor);
    drawLimb(ctx, 4 + lean, shoulderY + 10, 24, shoulderY + 32, bulky ? 12 : 8, armColor);
    hand(24, shoulderY + 18, glove);
    hand(26, shoulderY + 33, glove - 2);
  } else {
    // Guard stance: fists up, bouncing slightly with the idle bob.
    const bounce = Math.sin(fighter.stateFrame * 0.12) * 2;
    drawLimb(ctx, 10 + lean, shoulderY + 8, 24, shoulderY + 24 + bounce, bulky ? 12 : 8, armColor);
    hand(26, shoulderY + 25 + bounce, glove);
    drawLimb(ctx, -8 + lean, shoulderY + 8, 4, shoulderY + 30 - bounce, bulky ? 12 : 8, armColor);
    hand(6, shoulderY + 32 - bounce, glove - 2);
  }
}

/** A KO'd fighter lying flat, stars circling the head. */
function drawKnockedOutBody(ctx, fighter, c, bulky) {
  ctx.fillStyle = c.main;
  roundRect(ctx, -52, -18, 86, 16, 8);
  ctx.fill();
  ctx.fillStyle = c.pants;
  ctx.fillRect(30, -16, 34, 7);
  ctx.fillRect(30, -8, 30, 7);
  ctx.fillStyle = c.skin;
  ctx.beginPath();
  ctx.arc(-58, -12, bulky ? 14 : 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  const wobble = Math.sin(fighter.stateFrame * 0.15) * 4;
  ctx.fillText('*', -66 + wobble, -30);
  ctx.fillText('*', -50 - wobble, -34);
}

/** A thick line segment limb from (x1,y1) to (x2,y2). */
function drawLimb(ctx, x1, y1, x2, y2, width, color) {
  ctx.strokeStyle = color || '#3a3f5c';
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

/** Rounded rectangle path helper. */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** A travelling special wave: glowing core with a fading tail. */
export function drawProjectile(ctx, projectile) {
  const colors = projectile.owner.profile.id === 'kala'
    ? { core: '#ffb347', glow: 'rgba(255, 120, 60, 0.45)' }
    : { core: '#7fe7ff', glow: 'rgba(80, 180, 255, 0.45)' };
  const y = ARENA.groundY - 96;
  ctx.fillStyle = colors.glow;
  ctx.beginPath();
  ctx.ellipse(projectile.x - projectile.dir * 18, y, 34, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = colors.core;
  ctx.beginPath();
  ctx.ellipse(projectile.x, y, 22, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(projectile.x + projectile.dir * 6, y, 9, 6, 0, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * The fight HUD: both health bars (draining toward the centre), fighter
 * names, the round timer and the round-win pips under each bar.
 */
export function drawHud(ctx, p1, p2, secondsLeft, wins) {
  drawHealthBar(ctx, 28, 24, 380, p1.healthFraction, '#e63b2e', false);
  drawHealthBar(ctx, VIEW.width - 28 - 380, 24, 380, p2.healthFraction, '#2470d8', true);
  ctx.font = 'bold 19px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.fillText(p1.profile.displayName, 30, 66);
  ctx.textAlign = 'right';
  ctx.fillText(p2.profile.displayName, VIEW.width - 30, 66);
  drawRoundPips(ctx, 30, 74, wins.p1, '#e63b2e', false);
  drawRoundPips(ctx, VIEW.width - 30, 74, wins.p2, '#2470d8', true);
  // Timer medallion in the middle.
  ctx.fillStyle = '#171c30';
  ctx.beginPath();
  ctx.arc(480, 44, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = secondsLeft <= 10 ? '#ff6b5e' : '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.max(0, Math.ceil(secondsLeft))), 480, 53);
}

/** One angled health bar; `mirror` flips the drain direction for player 2. */
function drawHealthBar(ctx, x, y, width, fraction, color, mirror) {
  ctx.fillStyle = '#171c30';
  ctx.fillRect(x - 3, y - 3, width + 6, 24);
  ctx.fillStyle = '#3a1620';
  ctx.fillRect(x, y, width, 18);
  const filled = Math.max(0, Math.min(1, fraction)) * width;
  ctx.fillStyle = color;
  if (mirror) ctx.fillRect(x + width - filled, y, filled, 18);
  else ctx.fillRect(x, y, filled, 18);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  if (mirror) ctx.fillRect(x + width - filled, y, filled, 5);
  else ctx.fillRect(x, y, filled, 5);
}

/** Round-win dots under a health bar. */
function drawRoundPips(ctx, x, y, count, color, mirror) {
  for (let i = 0; i < 2; i += 1) {
    const cx = mirror ? x - 10 - i * 24 : x + 10 + i * 24;
    ctx.beginPath();
    ctx.arc(cx, y, 8, 0, Math.PI * 2);
    if (i < count) {
      ctx.fillStyle = color;
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}

/** A big centre banner: ROUND 1, FIGHT!, K.O., TIME UP, the winner's name. */
export function drawBanner(ctx, text, subText, color = '#ffd23f') {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 12, 24, 0.45)';
  ctx.fillRect(0, 196, VIEW.width, 128);
  ctx.textAlign = 'center';
  ctx.font = '900 74px sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#141828';
  ctx.strokeText(text, 480, 262);
  ctx.fillStyle = color;
  ctx.fillText(text, 480, 262);
  if (subText) {
    ctx.font = 'bold 24px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(subText, 480, 300);
  }
  ctx.restore();
}

/** The title menu: game name, the two modes, and how to start. */
export function drawMenu(ctx, selectedMode) {
  drawStage(ctx);
  ctx.textAlign = 'center';
  ctx.font = '900 64px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('KALA vs NUSA', 480, 150);
  ctx.font = 'bold 22px sans-serif';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText('A R E N A   D U E L', 480, 184);
  const options = [
    { label: '1  —  VS CPU', mode: 'cpu' },
    { label: '2  —  2P LOCAL', mode: 'local' },
  ];
  options.forEach((option, index) => {
    const y = 258 + index * 58;
    const active = selectedMode === option.mode;
    ctx.fillStyle = active ? '#ffd23f' : 'rgba(23, 28, 48, 0.85)';
    roundRect(ctx, 330, y - 32, 300, 46, 10);
    ctx.fill();
    ctx.fillStyle = active ? '#171c30' : '#eef1ff';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(option.label, 480, y);
  });
  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#c6cdea';
  ctx.fillText('Press 1 or 2 to choose, Enter to step into the ring', 480, 404);
  ctx.fillText('Best of 3 rounds · 60 seconds a round · hold away to block', 480, 430);
}

/**
 * Character select: both fighters posed large on their cards with their
 * titles and move lists, so the match-up reads before the first bell.
 */
export function drawCharacterSelect(ctx, kala, nusa, mode, notes) {
  drawStage(ctx);
  ctx.textAlign = 'center';
  ctx.font = '900 40px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('CHOOSE YOUR FIGHTER', 480, 74);
  drawFighterCard(ctx, kala, 96, 110, 'P1 · WASD + F G H', notes.kala);
  drawFighterCard(ctx, nusa, 564, 110, mode === 'cpu' ? 'CPU BRAIN' : 'P2 · ARROWS + K L ;', notes.nusa);
  ctx.font = 'bold 19px sans-serif';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText(mode === 'cpu' ? 'You are KALA — press Enter to fight' : 'Press Enter — both pads ready?', 480, 500);
}

/** One fighter card on the select screen, fighter posed inside it. */
function drawFighterCard(ctx, fighter, x, y, padLabel, moveLines) {
  const c = fighter.profile.colors;
  ctx.fillStyle = 'rgba(23, 28, 48, 0.88)';
  roundRect(ctx, x, y, 300, 330, 14);
  ctx.fill();
  ctx.strokeStyle = c.main;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = c.main;
  ctx.font = '900 34px sans-serif';
  ctx.fillText(fighter.profile.displayName, x + 150, y + 44);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(fighter.profile.title, x + 150, y + 66);
  // Pose the fighter large inside the card: park its arena x at 0, then
  // place the ground line where the card wants the feet.
  const parkedX = fighter.x;
  fighter.x = 0;
  ctx.save();
  ctx.translate(x + 150, y + 264);
  ctx.scale(1.15, 1.15);
  ctx.translate(0, -ARENA.groundY);
  drawFighter(ctx, fighter);
  ctx.restore();
  fighter.x = parkedX;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(padLabel, x + 150, y + 278);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = '#c6cdea';
  moveLines.forEach((line, index) => {
    ctx.fillText(line, x + 150, y + 298 + index * 16);
  });
}
