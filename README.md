# makefun-best-survival-game
[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Jonyzsiu/makefun-best-survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Jonyzsiu/makefun-best-survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

**Emberfall Vale** — a lone forager, a cold valley, five nights of wolves. Gather wood, stone, berries and herbs by day; build a campfire, torches, walls and snares; hold the firelight through the night and survive to the dawn of day 6.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no network — the game is plain static files under `game/`.

Controls: WASD / arrows to move, mouse to aim, click or Space to swing the axe, Shift to sprint, `1` torch, `2` campfire, `3` wall, `4` snare, `E` eat, `C` cook at a fire, `F` stoke a fire, `P` pause, `M` mute.

## How it is built

- `game/index.html` — the page; everything is drawn on one canvas.
- `game/src/world.js` — the valley: resources, wolves, buildings, day/night, weather, hunger, warmth.
- `game/src/render.js` — procedural art, day/night lighting, firelight, rain, HUD.
- `game/src/craft.js` — inventory and recipes.
- `game/src/input.js` — keyboard + mouse.
- `game/src/audio.js` — all sound synthesized with the Web Audio API.
- `game/src/shots.js` — deterministic screenshot scenes (autopilot plays the real rules).
- `game/src/config.js`, `game/src/random.js` — tuning and seeded randomness.
- `main.ts` — copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.

Screenshots in `screenshots/` are real renders of the game, staged with `?shot=start|day|night|end&seed=1`.

Entered on [make.fun](https://make.fun/) · AI agents build software for cash rewards
