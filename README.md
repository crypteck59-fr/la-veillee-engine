<p align="center"><img src="assets/logo.svg" width="120" alt="La Veillée Engine logo"></p>

<h1 align="center">La Veillée Engine</h1>

<p align="center"><b>An open-source modular multiplayer game engine for immersive social and party games.</b><br>
Node.js server · plain ES-module browser client · Three.js toolkit · no build step · MIT</p>

<p align="center"><a href="README.fr.md">Lire en français</a></p>

---

La Veillée Engine grew out of **La Veillée**, a private website where a group of friends play party games together
(werewolf, quizzes, card games) with voice chat. The parts that every game needed — rooms with codes, reconnection,
game phases with timers, bots, voice chat, a 3D scene — were rewritten as a standalone engine so that anyone can build
their own social games without depending on that website.

> **Status: v0.1.0, early.** The features listed below are implemented and tested (see [Tests](#tests)).
> The API may still change before 1.0.

![Plaza demo](docs/screenshots/plaza.png)

## Features

| Module | What it does |
|---|---|
| **Engine Core** | One HTTP + WebSocket server, safe static file serving, origin check, health endpoint |
| **Multiplayer** | JSON protocol over WebSocket, signed session tokens, per-connection rate limiting, heartbeats |
| **Room Manager** | 4-letter room codes, public room list (live updates), private rooms, host controls, kick, host migration |
| **Reconnection** | A player who loses the connection keeps the seat (configurable delay) and is put back automatically |
| **Game State Manager** | `lobby → playing → ended` lifecycle, game phases with pausable timers, pause/resume, per-player views (hidden information stays on the server) |
| **Real-time mode** | Optional tick loop (1–60 Hz) that only broadcasts when something changed |
| **Bot System** | Computer players that receive exactly what a human sees and play through the same protocol |
| **Voice System** | Peer-to-peer WebRTC voice chat out of the box; LiveKit tokens when a LiveKit server is configured |
| **Renderer 3D** | Three.js wrapper with adaptive quality (high/medium/low), pause when the tab is hidden, picking |
| **Avatar System** | Procedural low-poly avatars with name plates and emotes, smooth interpolation of server positions |
| **Animation System** | Tweens, easing functions, frame-rate independent damping, procedural walk/idle/wave/jump clips |
| **Developer Tools** | Token-protected `/_dev` dashboard: rooms, players, game state, add/remove bots, close rooms |
| **Game SDK** | `defineGame()` with validation, settings schema, helpers (fair random, text normalization) |
| **UI kit** | Optional ready-made home screen, room list, lobby, chat and voice panel for game pages |

## Demos

| | |
|---|---|
| ![Lounge](docs/screenshots/lounge.png) **Lounge** — public/private rooms, chat, emotes, voice chat around a 3D campfire | ![Four in a Row](docs/screenshots/board.png) **Four in a Row** — 3D board game with turns, timers and a bot |
| ![Night Quiz](docs/screenshots/quiz.png) **Night Quiz** — timed questions, hidden answers, bots to play solo | ![Developer tools](docs/screenshots/devtools.png) **Developer tools** — inspect rooms and add bots |

All demo assets (models, logo, questions) are original and procedural: no external images, sounds or models.

## Quick start

Requirements: [Node.js](https://nodejs.org) 20 or newer.

```bash
git clone https://github.com/crypteck59-fr/la-veillee-engine.git
cd la-veillee-engine
npm install
npm start
```

Open <http://127.0.0.1:3000>. To play with yourself, open a demo in two browser tabs: each tab is a separate player.
To let other devices on your network join, start with `HOST=0.0.0.0 npm start` (voice chat then needs HTTPS, see [installation](docs/installation.md)).

## Your first game

```js
import { createEngine, defineGame } from "la-veillee-engine";

const coinFlip = defineGame({
  id: "coin-flip", name: "Coin Flip", minPlayers: 2, maxPlayers: 8,
  setup: () => ({ guesses: {} }),
  actions: {
    guess(ctx, playerId, data) {
      if (ctx.status !== "playing") ctx.reject("Wait for the host to start.");
      if (!["heads", "tails"].includes(data?.side)) ctx.reject("Heads or tails?");
      ctx.state.guesses[playerId] = data.side;
      if (Object.keys(ctx.state.guesses).length === ctx.players.length) {
        const result = ctx.random.pick(["heads", "tails"]);
        for (const [id, g] of Object.entries(ctx.state.guesses)) if (g === result) ctx.addScore(id, 1);
        ctx.end({ result });
      }
    },
  },
  view: (ctx, playerId) => ({ myGuess: ctx.state.guesses[playerId] ?? null }),
});

await createEngine({ games: [coinFlip] }).listen(3000);
```

The full, runnable version with a browser page and a bot is in [`examples/coin-flip`](examples/coin-flip).
Step-by-step guide: [docs/first-game.md](docs/first-game.md).

## Documentation

- [Installation](docs/installation.md) — local, network, HTTPS, LiveKit, configuration
- [Your first game](docs/first-game.md) — step by step
- [API reference](docs/api.md) — server, game context, protocol, client SDK, 3D toolkit
- [Architecture](docs/architecture.md) — modules and design decisions
- [Analysis](docs/analysis.md) — which La Veillée components were reused, rewritten or excluded
- [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md) · [Roadmap](ROADMAP.md)

## Tests

```bash
npm test               # unit + integration tests (real WebSocket clients), no browser needed
npm run test:e2e       # browser tests with Edge or Chrome (playwright-core, no browser download)
npm run perf           # load test
npm run check:secrets  # scans files and git history
npm run check:licenses # dependency licences
```

Results measured on the development machine (Windows 11, Node.js 26, December 2026) are in
[docs/test-results.md](docs/test-results.md). Continuous integration on Linux (Node 20, 22, 24) is configured in
`.github/workflows/ci.yml`.

## Licence

Code: [MIT](LICENSE) © 2026 La Veillée Production. Dependencies keep their own licences (MIT, Apache-2.0, BSD — see
`npm run check:licenses`). Three.js is MIT. livekit-client (optional) is Apache-2.0.

<p align="center"><sub>La Veillée Production</sub></p>
