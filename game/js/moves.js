// moves.js — frame data for every move both fighters can throw.
//
// The whole match-up lives in this table: each move has its own reach (how far
// the hitbox extends from the fighter's chest), startup (frames before it can
// hit), active frames (frames it can hit), recovery (frames the attacker is
// stuck afterwards) and damage. KALA is the heavyweight: his jab is short and
// his heavy hook is slow to start but hits for 14. NUSA is the technician:
// longer legs give her jab and heavy more reach, her special starts faster,
// but everything she lands hurts a little less. Reading distance and punishing
// a whiffed heavy during its long recovery is how rounds are won.

export const FRAMES_PER_SECOND = 60;

/** One move's frame data. Reach and heights are in arena pixels. */
function move(name, startup, active, recovery, reach, height, damage, pushback, hitstun, blockstun, hitstop) {
  return { name, startup, active, recovery, reach, height, damage, pushback, hitstun, blockstun, hitstop };
}

/** KALA, the Red Hammer: bulky boxer, short arms, enormous hook. */
export const KALA_MOVES = {
  jab: move('jab', 4, 3, 8, 62, 34, 5, 6, 9, 6, 3),
  heavy: move('heavy', 11, 4, 17, 84, 40, 14, 14, 16, 10, 6),
  special: move('special', 15, 0, 24, 0, 30, 11, 10, 14, 9, 5),
  crouchHit: move('crouchHit', 6, 3, 11, 70, 20, 7, 8, 11, 7, 4),
};

/** NUSA, the Blue Blade: slim silat fighter, long kicks, quicker special. */
export const NUSA_MOVES = {
  jab: move('jab', 5, 3, 7, 74, 30, 4, 5, 8, 5, 3),
  heavy: move('heavy', 9, 4, 15, 98, 36, 11, 11, 14, 9, 5),
  special: move('special', 12, 0, 20, 0, 26, 9, 8, 12, 8, 5),
  crouchHit: move('crouchHit', 5, 3, 9, 82, 18, 6, 7, 10, 6, 4),
};

/** The travelling wave each fighter's special throws across the arena. */
export const PROJECTILE = {
  speed: 6.4,
  width: 46,
  height: 30,
  lifetimeFrames: 150,
};

/** Total frames a move locks its owner up, start to finish. */
export function moveTotalFrames(m) {
  return m.startup + m.active + m.recovery;
}

/** True while the move is in its active (can-hit) window. */
export function moveIsActive(m, frameInMove) {
  return frameInMove >= m.startup && frameInMove < m.startup + m.active;
}

/** The frame the special's projectile leaves the fighter's hands. */
export function specialReleaseFrame(m) {
  return m.startup;
}

/** One-line move summaries shown on the character-select cards. */
export const MATCHUP_NOTES = {
  kala: [
    'Jab: short, fast, 5 dmg',
    'Heavy hook: slow, 14 dmg',
    'Special: Ember Wave',
  ],
  nusa: [
    'Jab kick: long reach, 4 dmg',
    'Heavy kick: far, 11 dmg',
    'Special: Tide Wave',
  ],
};
