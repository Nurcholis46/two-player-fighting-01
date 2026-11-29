// fighter.js — the fighter state machine: idle, walk, crouch, jump, attacks
// with startup/active/recovery phases, hitstun, blockstun and KO.
//
// A fighter never decides hits by itself: main.js asks each fighter for its
// current hitbox (attackHitbox) and the other fighter's hurtbox, then calls
// takeHit. Blocking is holding away from the opponent while standing or
// crouching on the ground; a blocked hit deals no damage but still pushes
// the blocker back and locks them in blockstun for a few frames.

import { moveIsActive, moveTotalFrames, specialReleaseFrame } from './moves.js';

export const ARENA = { width: 960, groundY: 462, leftWall: 36, rightWall: 924 };

export const FIGHTER_KALA = {
  id: 'kala',
  displayName: 'KALA',
  title: 'THE RED HAMMER',
  bodyWidth: 58,
  bodyHeight: 132,
  walkSpeed: 3.1,
  jumpVelocity: 13.5,
  colors: { main: '#e63b2e', dark: '#8f1d14', skin: '#f2b183', accent: '#ffd23f', pants: '#3a3f5c' },
};

export const FIGHTER_NUSA = {
  id: 'nusa',
  displayName: 'NUSA',
  title: 'THE BLUE BLADE',
  bodyWidth: 46,
  bodyHeight: 128,
  walkSpeed: 3.9,
  jumpVelocity: 14.5,
  colors: { main: '#2470d8', dark: '#123f7d', skin: '#e8a06a', accent: '#7fe7ff', pants: '#22304d' },
};

const GRAVITY = 0.72;
const MAX_HEALTH = 100;

export class Fighter {
  constructor(profile, moves, startX, facing) {
    this.profile = profile;
    this.moves = moves;
    this.x = startX;
    this.y = 0; // height above the ground line, 0 = standing on it
    this.vy = 0;
    this.facing = facing; // 1 faces right, -1 faces left
    this.health = MAX_HEALTH;
    this.state = 'idle'; // idle | walk | crouch | jump | attack | hitstun | blockstun | ko
    this.stateFrame = 0;
    this.currentMove = null;
    this.moveFrame = 0;
    this.moveHasHit = false;
    this.stunFrames = 0;
    this.blocking = false;
    this.crouching = false;
    this.flashFrames = 0;
    this.walkCycle = 0;
  }

  /** Back to round-start condition at the given spot. */
  resetForRound(startX, facing) {
    this.x = startX;
    this.y = 0;
    this.vy = 0;
    this.facing = facing;
    this.health = MAX_HEALTH;
    this.state = 'idle';
    this.stateFrame = 0;
    this.currentMove = null;
    this.moveFrame = 0;
    this.moveHasHit = false;
    this.stunFrames = 0;
    this.blocking = false;
    this.crouching = false;
    this.flashFrames = 0;
  }

  get onGround() {
    return this.y <= 0;
  }

  /** Remaining health as a 0..1 fraction, for the HUD bars. */
  get healthFraction() {
    return this.health / MAX_HEALTH;
  }

  get busy() {
    return this.state === 'attack' || this.state === 'hitstun' || this.state === 'blockstun' || this.state === 'ko';
  }

  /** The box other attacks must overlap to hit this fighter. */
  hurtbox() {
    const h = this.crouching ? this.profile.bodyHeight * 0.62 : this.profile.bodyHeight;
    return {
      left: this.x - this.profile.bodyWidth / 2,
      right: this.x + this.profile.bodyWidth / 2,
      top: ARENA.groundY - this.y - h,
      bottom: ARENA.groundY - this.y,
    };
  }

  /** The box this fighter's current attack threatens, or null when not active. */
  attackHitbox() {
    if (this.state !== 'attack' || !this.currentMove) return null;
    if (!moveIsActive(this.currentMove, this.moveFrame)) return null;
    const chestY = ARENA.groundY - this.y - this.profile.bodyHeight * 0.72;
    const front = this.x + this.facing * (this.profile.bodyWidth / 2);
    const reachEnd = front + this.facing * this.currentMove.reach;
    return {
      left: Math.min(front, reachEnd),
      right: Math.max(front, reachEnd),
      top: chestY - this.currentMove.height / 2,
      bottom: chestY + this.currentMove.height / 2,
    };
  }

  /** Start a move from the move table; returns the move that began. */
  startMove(moveName) {
    this.currentMove = this.moves[moveName];
    this.moveFrame = 0;
    this.moveHasHit = false;
    this.state = 'attack';
    this.stateFrame = 0;
    return this.currentMove;
  }

  /** True on the single frame the special should spawn its projectile. */
  specialReleasesNow() {
    return this.state === 'attack' && this.currentMove && this.currentMove.name === 'special'
      && this.moveFrame === specialReleaseFrame(this.currentMove);
  }

  /**
   * Apply an incoming hit. `blocked` was decided by the caller from this
   * fighter's stance; returns what happened so main.js can play the right
   * sound, spark and hitstop.
   */
  takeHit(move, attackerFacing, blocked) {
    if (this.state === 'ko') return 'none';
    const push = move.pushback * attackerFacing;
    this.x = clampToArena(this.x + push);
    if (blocked) {
      this.state = 'blockstun';
      this.stunFrames = move.blockstun;
      this.stateFrame = 0;
      this.currentMove = null;
      return 'blocked';
    }
    this.health = Math.max(0, this.health - move.damage);
    this.flashFrames = 5;
    this.currentMove = null;
    if (this.health <= 0) {
      this.state = 'ko';
      this.stateFrame = 0;
      return 'ko';
    }
    this.state = 'hitstun';
    this.stunFrames = move.hitstun;
    this.stateFrame = 0;
    return 'hit';
  }

  /**
   * Advance one fixed frame. `input` is a snapshot from input.js (or the CPU
   * brain); `opponent` is only read for facing and block direction.
   */
  update(input, opponent) {
    this.stateFrame += 1;
    if (this.flashFrames > 0) this.flashFrames -= 1;
    if (this.state === 'ko') {
      this.applyGravity();
      return;
    }
    if (this.state === 'hitstun' || this.state === 'blockstun') {
      this.stunFrames -= 1;
      this.applyGravity();
      if (this.stunFrames <= 0) this.state = this.onGround ? 'idle' : 'jump';
      return;
    }
    if (this.state === 'attack') {
      this.moveFrame += 1;
      this.applyGravity();
      if (this.moveFrame >= moveTotalFrames(this.currentMove)) {
        this.currentMove = null;
        this.state = this.onGround ? 'idle' : 'jump';
      }
      return;
    }

    // Free states: face the opponent, then act on the snapshot.
    if (this.onGround) this.facing = opponent.x >= this.x ? 1 : -1;
    const awayHeld = (this.facing === 1 && input.left) || (this.facing === -1 && input.right);
    this.blocking = this.onGround && awayHeld;
    this.crouching = this.onGround && input.crouch;

    if (this.onGround) {
      if (input.jabPressed) { this.startMove(this.crouching ? 'crouchHit' : 'jab'); return; }
      if (input.heavyPressed) { this.startMove('heavy'); return; }
      if (input.specialPressed) { this.startMove('special'); return; }
      if (input.jumpPressed && !this.crouching) {
        this.vy = this.profile.jumpVelocity;
        this.state = 'jump';
        this.stateFrame = 0;
      }
    } else if (input.jabPressed) {
      this.startMove('jab'); // air jab
      return;
    }

    if (this.onGround && !this.crouching) {
      const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (dir !== 0) {
        this.x = clampToArena(this.x + dir * this.profile.walkSpeed);
        this.state = 'walk';
        this.walkCycle += 1;
      } else {
        this.state = 'idle';
      }
    } else if (this.crouching) {
      this.state = 'crouch';
    }
    this.applyGravity();
    if (!this.onGround) this.state = 'jump';
    else if (this.state === 'jump') this.state = 'idle';
  }

  applyGravity() {
    if (this.y > 0 || this.vy > 0) {
      this.y += this.vy;
      this.vy -= GRAVITY;
      if (this.y <= 0) {
        this.y = 0;
        this.vy = 0;
      }
    }
  }
}

/** Keep a fighter's centre inside the arena walls. */
export function clampToArena(x) {
  return Math.max(ARENA.leftWall, Math.min(ARENA.rightWall, x));
}

/** Axis-aligned box overlap test used for every hit check. */
export function boxesOverlap(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}
