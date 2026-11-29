// main.js — match orchestration: screens (menu, character select, round
// intro, fight, round end, match end), the fixed-step simulation loop,
// hit resolution with hitstop, projectiles, and the ?shot= staging that
// plays the real rules forward to the exact frames the screenshots show.
//
// The simulation runs at a fixed 60 steps a second whatever the display
// does, so frame data in moves.js means the same thing on every machine.

import { FIGHTER_KALA, FIGHTER_NUSA, Fighter, boxesOverlap, ARENA } from './fighter.js';
import { KALA_MOVES, NUSA_MOVES, PROJECTILE, MATCHUP_NOTES } from './moves.js';
import { PAD_KEYS, PadInput, attachKeyboard, emptySnapshot } from './input.js';
import { CpuBrain } from './ai.js';
import { SoundKit } from './audio.js';
import {
  Sparks, drawStage, drawFighter, drawProjectile, drawHud,
  drawBanner, drawMenu, drawCharacterSelect,
} from './render.js';

const STEP = 1 / 60;
const ROUND_SECONDS = 60;
const WINS_NEEDED = 2;
const INTRO_FRAMES = 100;
const ROUND_END_FRAMES = 170;

const canvas = document.getElementById('fight-canvas');
const ctx = canvas.getContext('2d');

const pad1 = new PadInput(PAD_KEYS.p1);
const pad2 = new PadInput(PAD_KEYS.p2);
attachKeyboard(pad1, pad2);

const sound = new SoundKit();
const sparks = new Sparks();
const brain = new CpuBrain(0.62);

const game = {
  screen: 'menu', // menu | select | intro | fight | roundEnd | matchEnd
  mode: 'cpu', // cpu | local
  screenFrame: 0,
  round: 1,
  wins: { p1: 0, p2: 0 },
  timerFrames: ROUND_SECONDS * 60,
  hitstopFrames: 0,
  shakeFrames: 0,
  projectiles: [],
  roundWinner: null,
  endReason: '',
  shotMode: null,
  lastHitAt: -1,
  frameCount: 0,
};

const p1 = new Fighter(FIGHTER_KALA, KALA_MOVES, 300, 1);
const p2 = new Fighter(FIGHTER_NUSA, NUSA_MOVES, 660, -1);

/** Menu and flow keys that are not part of either pad. */
window.addEventListener('keydown', (event) => {
  sound.ensureContext();
  if (event.code === 'KeyM') sound.setEnabled(!sound.enabled);
  if (game.shotMode) return;
  if (game.screen === 'menu') {
    if (event.code === 'Digit1') { game.mode = 'cpu'; sound.playSelect(); }
    if (event.code === 'Digit2') { game.mode = 'local'; sound.playSelect(); }
    if (event.code === 'Enter') { game.screen = 'select'; game.screenFrame = 0; sound.playSelect(); }
  } else if (game.screen === 'select') {
    if (event.code === 'Enter') startMatch();
  } else if (game.screen === 'matchEnd') {
    if (event.code === 'Enter') { game.screen = 'menu'; game.screenFrame = 0; }
  }
});

/** Reset the whole match: round 1, no wins, fresh fighters. */
function startMatch() {
  pad1.clearAll();
  pad2.clearAll();
  game.round = 1;
  game.wins = { p1: 0, p2: 0 };
  startRound();
}

/** Reset one round and show the ROUND banner. */
function startRound() {
  p1.resetForRound(300, 1);
  p2.resetForRound(660, -1);
  game.projectiles = [];
  game.timerFrames = ROUND_SECONDS * 60;
  game.hitstopFrames = 0;
  game.roundWinner = null;
  game.screen = 'intro';
  game.screenFrame = 0;
}

/** Spawn a fighter's special wave at chest height, travelling their way. */
function spawnProjectile(owner) {
  game.projectiles.push({
    x: owner.x + owner.facing * 40,
    dir: owner.facing,
    owner,
    life: PROJECTILE.lifetimeFrames,
  });
  sound.playSpecial();
}

/** The projectile's hit box at its current position. */
function projectileBox(p) {
  const y = ARENA.groundY - 96;
  return {
    left: p.x - PROJECTILE.width / 2,
    right: p.x + PROJECTILE.width / 2,
    top: y - PROJECTILE.height / 2,
    bottom: y + PROJECTILE.height / 2,
  };
}

/**
 * Resolve one attacker's active hitbox against the defender. Blocking is
 * holding away on the ground while free to act; a clean hit flashes the
 * defender, bursts gold sparks, freezes the action for the move's hitstop
 * frames and shakes the arena a little on heavies.
 */
function resolveStrike(attacker, defender) {
  const hitbox = attacker.attackHitbox();
  if (!hitbox || attacker.moveHasHit) return;
  if (!boxesOverlap(hitbox, defender.hurtbox())) return;
  attacker.moveHasHit = true;
  const move = attacker.currentMove;
  const blocked = defender.blocking && defender.onGround && !defender.busy;
  const result = defender.takeHit(move, attacker.facing, blocked);
  const sparkX = defender.x - attacker.facing * 20;
  const sparkY = ARENA.groundY - defender.y - 88;
  if (result === 'blocked') {
    sparks.burst(sparkX, sparkY, true, 10);
    sound.playBlock();
    game.hitstopFrames = 2;
  } else if (result === 'hit' || result === 'ko') {
    sparks.burst(sparkX, sparkY, false, move.name === 'heavy' ? 22 : 14);
    if (move.name === 'heavy') { sound.playHeavyHit(); game.shakeFrames = 6; }
    else sound.playHit();
    game.hitstopFrames = move.hitstop;
    game.lastHitAt = game.frameCount;
    if (result === 'ko') endRound(attacker, 'K.O.');
  }
}

/** Resolve travelling waves against fighters and against each other. */
function resolveProjectiles() {
  for (const p of game.projectiles) {
    const defender = p.owner === p1 ? p2 : p1;
    if (defender.state === 'ko') continue;
    if (!boxesOverlap(projectileBox(p), defender.hurtbox())) continue;
    const move = p.owner.moves.special;
    const blocked = defender.blocking && defender.onGround && !defender.busy;
    const result = defender.takeHit(move, p.dir, blocked);
    sparks.burst(p.x, ARENA.groundY - 96, result === 'blocked', 16);
    if (result === 'blocked') sound.playBlock();
    else { sound.playHit(); game.lastHitAt = game.frameCount; }
    game.hitstopFrames = Math.max(game.hitstopFrames, move.hitstop);
    p.life = 0;
    if (result === 'ko') endRound(p.owner, 'K.O.');
  }
  if (game.projectiles.length === 2) {
    const [a, b] = game.projectiles;
    if (boxesOverlap(projectileBox(a), projectileBox(b))) {
      sparks.burst((a.x + b.x) / 2, ARENA.groundY - 96, true, 18);
      a.life = 0;
      b.life = 0;
    }
  }
  game.projectiles = game.projectiles.filter((p) => p.life > 0 && p.x > -60 && p.x < 1020);
}

/** End the round: record the winner, banner, then next round or match end. */
function endRound(winner, reason) {
  if (game.screen === 'roundEnd' || game.screen === 'matchEnd') return;
  game.roundWinner = winner;
  game.endReason = reason;
  if (winner === p1) game.wins.p1 += 1;
  else if (winner === p2) game.wins.p2 += 1;
  game.screen = 'roundEnd';
  game.screenFrame = 0;
  if (reason === 'K.O.') sound.playKo();
  else sound.playBell();
}

/** Keep the fighters from standing inside each other. */
function separateFighters() {
  const minGap = 46;
  const gap = p2.x - p1.x;
  if (Math.abs(gap) < minGap && p1.state !== 'ko' && p2.state !== 'ko') {
    const push = (minGap - Math.abs(gap)) / 2;
    const dir = gap >= 0 ? 1 : -1;
    p1.x = Math.max(ARENA.leftWall, Math.min(ARENA.rightWall, p1.x - dir * push));
    p2.x = Math.max(ARENA.leftWall, Math.min(ARENA.rightWall, p2.x + dir * push));
  }
}

/** One fixed simulation step of the fight itself. */
function stepFight(input1, input2) {
  p1.update(input1, p2);
  p2.update(input2, p1);
  separateFighters();
  if (p1.specialReleasesNow()) spawnProjectile(p1);
  if (p2.specialReleasesNow()) spawnProjectile(p2);
  for (const p of game.projectiles) {
    p.x += p.dir * PROJECTILE.speed;
    p.life -= 1;
  }
  resolveStrike(p1, p2);
  resolveStrike(p2, p1);
  resolveProjectiles();
  sparks.update();
  if (game.shakeFrames > 0) game.shakeFrames -= 1;
  if (game.screen === 'fight') {
    game.timerFrames -= 1;
    if (game.timerFrames <= 0) {
      if (p1.health === p2.health) endRound(null, 'DRAW');
      else endRound(p1.health > p2.health ? p1 : p2, 'TIME UP');
    }
  }
}

/** Advance whichever screen is showing by one frame. */
function stepGame() {
  game.frameCount += 1;
  game.screenFrame += 1;
  pad1.tick();
  pad2.tick();
  if (game.hitstopFrames > 0) {
    game.hitstopFrames -= 1;
    return; // frozen frame: the hit lands, the world holds its breath
  }
  if (game.screen === 'intro') {
    if (game.screenFrame === 1) sound.playBell();
    if (game.screenFrame >= INTRO_FRAMES) {
      game.screen = 'fight';
      game.screenFrame = 0;
    }
    return;
  }
  if (game.screen === 'fight' || game.screen === 'roundEnd') {
    const input1 = pad1.snapshot();
    const input2 = game.mode === 'cpu'
      ? brain.think(p2, p1, game.projectiles)
      : pad2.snapshot();
    if (game.screen === 'roundEnd') {
      stepFight(emptySnapshot(), emptySnapshot());
      if (game.screenFrame >= ROUND_END_FRAMES) {
        if (game.wins.p1 >= WINS_NEEDED || game.wins.p2 >= WINS_NEEDED) {
          game.screen = 'matchEnd';
          game.screenFrame = 0;
        } else {
          game.round += 1;
          startRound();
        }
      }
    } else {
      stepFight(input1, input2);
    }
  }
}

/** Draw the current screen. */
function render() {
  ctx.save();
  if (game.shakeFrames > 0) {
    ctx.translate((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 5);
  }
  if (game.screen === 'menu') {
    drawMenu(ctx, game.mode);
  } else if (game.screen === 'select') {
    drawCharacterSelect(ctx, p1, p2, game.mode, MATCHUP_NOTES);
  } else {
    drawStage(ctx);
    for (const p of game.projectiles) drawProjectile(ctx, p);
    drawFighter(ctx, p1);
    drawFighter(ctx, p2);
    sparks.draw(ctx);
    drawHud(ctx, p1, p2, game.timerFrames / 60, game.wins);
    if (game.screen === 'intro') {
      if (game.screenFrame < 62) drawBanner(ctx, `ROUND ${game.round}`, 'Best of 3 — first to 2 rounds');
      else drawBanner(ctx, 'FIGHT!', '', '#ff6b5e');
    } else if (game.screen === 'roundEnd') {
      const sub = game.roundWinner
        ? `${game.roundWinner.profile.displayName} takes round ${game.round}`
        : 'Nobody takes the round';
      drawBanner(ctx, game.endReason, sub, game.endReason === 'K.O.' ? '#ff6b5e' : '#ffd23f');
    } else if (game.screen === 'matchEnd') {
      const winner = game.wins.p1 > game.wins.p2 ? p1 : p2;
      drawBanner(ctx, `${winner.profile.displayName} WINS`, 'Press Enter for the menu', '#ffd23f');
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Screenshot staging (?shot=cover|special|ko|select&seed=1). Each scene plays
// the real simulation forward with scripted pad snapshots — the same code
// path a human game takes — and stops on the frame the screenshot shows.
// ---------------------------------------------------------------------------

/** Build a pad snapshot from the few fields a script cares about. */
function scripted(partial) {
  return Object.assign(emptySnapshot(), partial);
}

/** Run `frames` fight steps with constant scripted inputs. */
function runScript(frames, input1, input2) {
  for (let i = 0; i < frames; i += 1) {
    game.frameCount += 1;
    if (game.hitstopFrames > 0) { game.hitstopFrames -= 1; continue; }
    stepFight(input1, input2);
    if (game.screen === 'roundEnd') break;
  }
}

/** Stage the named screenshot scene; returns true when staged. */
function stageShot(name) {
  game.shotMode = name;
  brain.seedRandom(7);
  if (name === 'select') {
    game.screen = 'select';
    p1.resetForRound(300, 1);
    p2.resetForRound(660, -1);
    render();
    return true;
  }
  game.mode = 'local';
  startMatch();
  game.screen = 'fight';
  game.screenFrame = 0;

  if (name === 'cover') {
    // Walk together and trade blows so both bars show real damage, then
    // stop on the exact frame KALA's heavy hook lands: arm extended, gold
    // sparks bursting, hitstop holding the pose. closeGap re-closes the
    // distance after every pushback so each scripted strike truly connects.
    const closeGap = () => {
      for (let i = 0; i < 90 && Math.abs(p2.x - p1.x) > 54; i += 1) {
        runScript(1, scripted({ right: true }), scripted({ left: true }));
      }
    };
    closeGap();
    runScript(2, scripted({ jabPressed: true }), scripted({}));
    runScript(16, scripted({}), scripted({}));
    closeGap();
    runScript(2, scripted({}), scripted({ jabPressed: true }));
    runScript(18, scripted({}), scripted({}));
    closeGap();
    runScript(2, scripted({}), scripted({ heavyPressed: true }));
    runScript(34, scripted({}), scripted({}));
    closeGap();
    runScript(2, scripted({ jabPressed: true }), scripted({}));
    runScript(18, scripted({}), scripted({}));
    closeGap();
    const hitBefore = game.lastHitAt;
    for (let i = 0; i < 60; i += 1) {
      runScript(1, scripted({ heavyPressed: i === 0 }), scripted({}));
      if (game.lastHitAt !== hitBefore) break;
    }
    game.timerFrames = 47 * 60;
    render();
    return true;
  }
  if (name === 'special') {
    // NUSA throws her Tide Wave from mid-range; stop with the wave halfway
    // across the arena and KALA walking into its path.
    runScript(6, scripted({}), scripted({ specialPressed: true }));
    for (let i = 0; i < 80; i += 1) {
      runScript(1, scripted({ right: true }), scripted({}));
      if (game.projectiles.length > 0 && game.projectiles[0].x < 500) break;
    }
    game.timerFrames = 52 * 60;
    render();
    return true;
  }
  if (name === 'ko') {
    // Wear NUSA down with clean hits, finish with the heavy hook, and stop
    // on the K.O. banner with the winner standing over the fallen fighter.
    runScript(34, scripted({ right: true }), scripted({ left: true }));
    for (let hit = 0; hit < 9 && game.screen === 'fight'; hit += 1) {
      runScript(2, scripted({ heavyPressed: true }), scripted({}));
      runScript(40, scripted({ right: true }), scripted({ left: true }));
    }
    runScript(26, scripted({}), scripted({}));
    render();
    return true;
  }
  return false;
}

// Boot: a ?shot= scene stages itself; otherwise the live loop runs.
const shotParam = new URLSearchParams(window.location.search).get('shot');
if (shotParam && stageShot(shotParam)) {
  document.title = `shot:${shotParam}`;
} else {
  let accumulator = 0;
  let lastTime = performance.now();
  const loop = (now) => {
    accumulator += Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    while (accumulator >= STEP) {
      stepGame();
      accumulator -= STEP;
    }
    render();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
