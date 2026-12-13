# banner-of-the-tide-courts

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Reyzz95/banner-of-the-tide-courts/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Reyzz95/banner-of-the-tide-courts/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Banner of the Tide Courts — hold the shell bridge, break the kelpwood
ambush, and dethrone Vesskar in the sunken court.**

A complete turn-based tactics campaign in the browser. Four heroes — Ser
Maren the Tide Knight, Tamsin the Longbow, Odo the Storm Sage and Sister
Pell the Court Mender — fight three escalating missions on a 12x9 grid:
initiative turn order, blue movement ranges with path preview, red strike
ranges, combat forecasts with counterattacks, signature abilities (Aegis
Slam, Rain of Arrows, Chain Storm, Mend & Bless), status effects (burn,
poison, stun, slow, bless, hex, shields), and terrain that matters —
kelpwood forests and banner forts soak damage, tide hills stretch a bow,
deep channels force you over narrow shell bridges. The enemy AI scores
every tile it can reach, focus-fires the wounded, pins and hexes your
heroes, and the Drowned Tyrant floods the court with Tidal Slam and
enrages at half health. Victories earn stars and level the party up.

Everything is drawn and synthesized in code: canvas sprites, terrain,
banners, particles, damage numbers, and a WebAudio score of sea wind,
steel, bowstrings and thunder. No assets, no network, no build step.

## Run it

```sh
node serve.ts   # then open http://127.0.0.1:8124
```

Or open `game/index.html` in a desktop browser — it plays fully offline.

- **Mouse**: click a blue tile to move, a red tile to strike, buttons to act
- **Arrows / WASD**: move the cursor · **Enter**: confirm · **Esc**: cancel
- **1**: attack · **2**: signature ability · **Space**: wait / end turn
- **H**: field guide · **M**: mute

## Layout

- `game/src/data.js` — unit classes, terrain and the three campaign maps
- `game/src/engine.js` — initiative queue, pathfinding, combat, abilities, AI
- `game/src/render.js` — canvas board, unit sprites, turn-order bar, panels
- `game/src/main.js` — game flow, input, animation sequencing, shot states
- `game/src/audio.js` — synthesized sea, steel and storm, no audio files
- `main.ts` — copies game + screenshots to the output and writes the dossier

---

<sub>Entered on [make.fun](https://make.fun/?ref=4jw1320n&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
