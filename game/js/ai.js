// ai.js — the CPU brain for VS CPU mode.
//
// The brain plays the same game a human does: it only produces input
// snapshots (the exact shape input.js makes), so every move it throws obeys
// the same frame data. It keeps a preferred spacing, walks in when far,
// blocks when it sees the opponent start an attack in range, punishes whiffed
// heavies during their recovery, and occasionally jumps or throws its
// special from mid-range. A short reaction delay keeps it beatable: reading
// its habits (it loves to jab after blocking) is how a human wins.

import { emptySnapshot } from './input.js';

export class CpuBrain {
  constructor(difficulty = 0.62) {
    this.difficulty = difficulty; // 0..1 — reaction speed and aggression
    this.decisionCooldown = 0;
    this.plan = 'approach';
    this.planFrames = 0;
    this.randomState = 1234567;
  }

  /** Deterministic small RNG so screenshot staging replays identically. */
  nextRandom() {
    this.randomState = (this.randomState * 1103515245 + 12345) & 0x7fffffff;
    return this.randomState / 0x7fffffff;
  }

  seedRandom(seed) {
    this.randomState = seed >>> 0 || 1;
  }

  /**
   * Produce this frame's input snapshot for `self` fighting `opponent`.
   * `projectiles` lets the brain jump or block an incoming wave.
   */
  think(self, opponent, projectiles) {
    const input = emptySnapshot();
    if (self.busy) return input;
    const distance = Math.abs(opponent.x - self.x);
    const toward = opponent.x >= self.x ? 'right' : 'left';
    const away = toward === 'right' ? 'left' : 'right';

    // React to an incoming projectile: jump it or block it.
    const incoming = projectiles.find((p) => p.owner !== self && Math.abs(p.x - self.x) < 190);
    if (incoming && self.onGround) {
      if (this.nextRandom() < 0.45) input.jumpPressed = true;
      else input[away] = true;
      return input;
    }

    // Block when the opponent's attack is starting up inside its reach.
    if (opponent.state === 'attack' && opponent.currentMove && self.onGround) {
      const reach = opponent.currentMove.reach + 60;
      if (distance < reach && this.nextRandom() < this.difficulty + 0.25) {
        input[away] = true;
        return input;
      }
    }

    // Punish a whiff: opponent stuck in recovery close by. A sharper brain
    // (higher difficulty) spots the punish from a little further away.
    if (opponent.state === 'attack' && opponent.currentMove
      && opponent.moveFrame > opponent.currentMove.startup + opponent.currentMove.active) {
      if (distance < 120 + this.difficulty * 60) {
        input.heavyPressed = true;
        return input;
      }
      input[toward] = true;
      return input;
    }

    // Re-plan a few times a second instead of twitching every frame.
    this.decisionCooldown -= 1;
    if (this.decisionCooldown <= 0) {
      this.decisionCooldown = 14 + Math.floor(this.nextRandom() * 18);
      const roll = this.nextRandom();
      if (distance > 330) this.plan = roll < 0.3 ? 'special' : 'approach';
      else if (distance > 150) this.plan = roll < 0.55 ? 'approach' : (roll < 0.75 ? 'special' : 'hopIn');
      else this.plan = roll < 0.5 ? 'jab' : (roll < 0.72 ? 'heavy' : (roll < 0.86 ? 'retreat' : 'crouchHit'));
    }

    switch (this.plan) {
      case 'approach':
        input[toward] = true;
        break;
      case 'retreat':
        input[away] = true;
        break;
      case 'special':
        input.specialPressed = true;
        this.plan = 'approach';
        break;
      case 'hopIn':
        input.jumpPressed = true;
        input[toward] = true;
        this.plan = 'approach';
        break;
      case 'jab':
        if (distance < 130) { input.jabPressed = true; this.plan = 'approach'; }
        else input[toward] = true;
        break;
      case 'heavy':
        if (distance < 160) { input.heavyPressed = true; this.plan = 'approach'; }
        else input[toward] = true;
        break;
      case 'crouchHit':
        if (distance < 130) { input.crouch = true; input.jabPressed = true; this.plan = 'approach'; }
        else input[toward] = true;
        break;
      default:
        input[toward] = true;
    }
    return input;
  }
}
