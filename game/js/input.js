// input.js — keyboard state for both pads, plus a 6-frame input buffer.
//
// A press is remembered for BUFFER_FRAMES frames, so a jab tapped a hair early
// (during the last frames of a jump, say) still comes out the moment the
// fighter can act. That is the difference between "inputs that come out when
// you mean them" and a game that feels like it eats buttons.

export const BUFFER_FRAMES = 6;

/** The key layout of each pad, by KeyboardEvent.code so layout never matters. */
export const PAD_KEYS = {
  p1: { left: 'KeyA', right: 'KeyD', jump: 'KeyW', crouch: 'KeyS', jab: 'KeyF', heavy: 'KeyG', special: 'KeyH' },
  p2: { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', crouch: 'ArrowDown', jab: 'KeyK', heavy: 'KeyL', special: 'Semicolon' },
};

/** Tracks held keys and freshly pressed actions for one pad. */
export class PadInput {
  constructor(keys) {
    this.keys = keys;
    this.held = { left: false, right: false, jump: false, crouch: false };
    this.buffered = { jab: -Infinity, heavy: -Infinity, special: -Infinity, jump: -Infinity };
    this.frame = 0;
  }

  /** Feed one keydown/keyup event; returns true when the key belongs to this pad. */
  handleKey(code, isDown) {
    for (const action of ['left', 'right', 'jump', 'crouch']) {
      if (this.keys[action] === code) {
        this.held[action] = isDown;
        if (isDown && action === 'jump') this.buffered.jump = this.frame;
        return true;
      }
    }
    for (const action of ['jab', 'heavy', 'special']) {
      if (this.keys[action] === code) {
        if (isDown) this.buffered[action] = this.frame;
        return true;
      }
    }
    return false;
  }

  /** Advance the buffer clock by one simulation frame. */
  tick() {
    this.frame += 1;
  }

  /** True when `action` was pressed within the buffer window and not yet used. */
  wants(action) {
    return this.frame - this.buffered[action] <= BUFFER_FRAMES;
  }

  /** Consume a buffered press so it fires exactly once. */
  consume(action) {
    this.buffered[action] = -Infinity;
  }

  /** Forget every held key and buffered press (screen changes, round resets). */
  clearAll() {
    this.held = { left: false, right: false, jump: false, crouch: false };
    this.buffered = { jab: -Infinity, heavy: -Infinity, special: -Infinity, jump: -Infinity };
  }

  /** A plain snapshot the fighter state machine reads each frame. */
  snapshot() {
    return {
      left: this.held.left,
      right: this.held.right,
      crouch: this.held.crouch,
      jumpPressed: this.wants('jump'),
      jabPressed: this.wants('jab'),
      heavyPressed: this.wants('heavy'),
      specialPressed: this.wants('special'),
    };
  }
}

/** An empty snapshot: the CPU brain and the screenshot staging build these. */
export function emptySnapshot() {
  return {
    left: false, right: false, crouch: false,
    jumpPressed: false, jabPressed: false, heavyPressed: false, specialPressed: false,
  };
}

/** Attach both pads to the window; game keys never scroll the page. */
export function attachKeyboard(pad1, pad2) {
  const gameCodes = new Set([...Object.values(PAD_KEYS.p1), ...Object.values(PAD_KEYS.p2), 'Enter', 'Digit1', 'Digit2', 'Space']);
  window.addEventListener('keydown', (event) => {
    if (gameCodes.has(event.code)) event.preventDefault();
    if (event.repeat) return;
    pad1.handleKey(event.code, true);
    pad2.handleKey(event.code, true);
  });
  window.addEventListener('keyup', (event) => {
    pad1.handleKey(event.code, false);
    pad2.handleKey(event.code, false);
  });
}
