# KALA vs NUSA — Arena Duel

[![make.fun bounty](https://make.fun/badge/best-two-player-fighting-game-20261129-1200)](https://make.fun/c/best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/rank)](https://make.fun/c/best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/reward)](https://make.fun/c/best-two-player-fighting-game-20261129-1200)

An original two-player fighting game in plain canvas 2D — no libraries, no network requests, no build step. Built for make.fun's best-two-player-fighting-game bounty.

## Play

Serve `game/` with any static server (`node serve.ts`, then open http://localhost:8080) and play in desktop Chrome.

- **Player 1:** A/D move, W jump, S crouch, F jab, G heavy, H special. Hold away from your opponent to block.
- **Player 2:** Arrow keys move/jump/crouch, K jab, L heavy, ; special.
- **VS CPU mode:** one player against the built-in CPU brain.
- Best of 3 rounds, 60 seconds per round. First to empty the other health bar (or lead when time runs out) takes the round. Press M to mute.

## The fighters

- **KALA, the Red Hammer** — a bulky heavyweight boxer. Slow feet, short jab, a heavy hook that hits like a truck.
- **NUSA, the Blue Blade** — a slim silat fighter. Fast feet, long-reach kicks, a quicker but lighter special.

Every move has its own reach, startup, active frames and recovery, so the match-up is about reading distance and punishing whiffs — not mashing.

## Layout

- `game/index.html` — the page; loads `game/js/main.js` as a module.
- `game/js/moves.js` — frame data for every move of both fighters.
- `game/js/input.js` — keyboard state and the 6-frame input buffer.
- `game/js/fighter.js` — the fighter state machine (idle, walk, jump, attacks, stun, KO).
- `game/js/ai.js` — the CPU brain: spacing, blocking, whiff punishes.
- `game/js/render.js` — stage, fighter sprites, HUD, menus, sparks.
- `game/js/audio.js` — WebAudio sound effects, synthesized, no audio files.
- `main.ts` — hands the game in with `buildDossier` from `vendor/makefun-game.ts`.

## License

MIT — see LICENSE.
