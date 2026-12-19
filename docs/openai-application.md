# La Veillée Engine — project presentation

*Prepared for an application to an OpenAI programme supporting open-source projects. Draft, to be reviewed by the
project owner before sending. All facts below are verifiable in the repository; no figure is estimated or invented.*

**Repository:** https://github.com/crypteck59-fr/la-veillee-engine
**Licence:** MIT · **Version:** 0.1.0 (December 2026) · **Author:** La Veillée Production (one independent developer)

## 1. Vision

Party games and social games are among the best ways people spend time together online, but building one means
solving the same hard problems every time: rooms and invitation codes, players who lose their connection, timers that
must be fair, hidden information that must stay hidden, bots to fill empty seats, voice chat, a 3D scene that runs on
a phone. La Veillée Engine packages those solutions so that a hobbyist, a teacher or a small studio can focus on the
rules and the fun of their game.

The engine comes from real use: it was extracted from **La Veillée**, a private website where a group of friends
plays werewolf, quizzes and card games together every week with voice chat. The engine is the reusable,
cleaned-up, documented core of that experience, free of the website's private content.

## 2. Usefulness for the open-source community

- **A small, readable codebase**: server in plain Node.js with one runtime dependency (`ws`), browser code as plain ES
  modules with no build step. It can be read in an afternoon and used for teaching multiplayer architecture.
- **Correct defaults that are easy to get wrong**: server-authoritative state, per-player views, signed reconnection
  tokens, rate limiting, origin checks, payload limits.
- **Bots as first-class citizens**: bots use the same protocol as humans, so every game can be tested and played solo.
- **Privacy-friendly voice**: peer-to-peer by default (no third-party service needed), LiveKit when you self-host.
- **Permissive licence** (MIT) and only permissively licensed dependencies (MIT, Apache-2.0, BSD).

The project was published on 19 December 2026; there are no users or contributors outside the author yet.

## 3. Technical architecture

```
Browser: game page → UI kit → EngineClient (WebSocket, reconnection) · Renderer 3D (Three.js) · Avatars · Animation · Voice (WebRTC / LiveKit)
Server:  Engine Core (HTTP, WebSocket) → Multiplayer protocol → Room Manager → Game State Manager → your defineGame() rules
         + Bot System · Voice signalling / LiveKit tokens · Developer Tools (/_dev)
```

Details: [architecture.md](architecture.md), API: [api.md](api.md).

## 4. Features available today (v0.1.0)

All of these are implemented and covered by automated tests ([test-results.md](test-results.md)):

- Public and private rooms with 4-letter codes, live public room list, host controls (start, settings, pause, kick,
  bots, restart), host migration.
- Reconnection: seats kept for a configurable time; reloading a page puts the player back in the game.
- Game lifecycle, phases with pausable timers, real-time tick loop, settings schema with validation.
- Bots in any game that defines a `bot()` strategy.
- Peer-to-peer voice chat (tested between two browsers), LiveKit token generation (unit-tested; not yet tested against
  a real LiveKit server).
- Three.js toolkit: adaptive-quality renderer, procedural avatars with interpolation, animation system.
- Developer dashboard, secret scanner, licence checker, GitHub Actions CI (passing on Linux with Node 20, 22, 24 and Chrome).
- Four demos (social lounge with 3D campfire, 3D plaza, 3D Four in a Row, timed quiz) and a minimal example.

Measured on the development PC: 1000 simulated clients in 250 rooms with a median round trip of 15 ms; 250 clients
reconnecting at once were all back in their rooms in 0.25 s.

Screenshots (real captures made by the browser tests, `docs/screenshots/`):

| Lounge — voice chat around a 3D campfire | Plaza — real-time 3D avatars |
|---|---|
| ![Lounge](screenshots/lounge.png) | ![Plaza](screenshots/plaza.png) |
| **Four in a Row — 3D board against a bot** | **Night Quiz — timed questions** |
| ![Four in a Row](screenshots/board.png) | ![Night Quiz](screenshots/quiz.png) |

Demonstrations: run `npm start` and open the four demos from the home page; `examples/coin-flip` is the smallest complete game.
Component analysis of the original website: [analysis.md](analysis.md).

## 5. Use of AI coding tools, and of Codex

- Version 0.1.0 was written with **Claude Code** (Anthropic) working under the owner's direction, as documented in
  `SUIVI_DEVELOPPEMENT.md` and the git history (commits carry a co-author line).
- **Codex has not been used yet.** The repository is prepared for it: `AGENTS.md` gives Codex the project rules
  (no secrets, only redistributable assets, never invent results, tests before commit), commands and code layout;
  `SUIVI_DEVELOPPEMENT.md` is a running log so that an agent can pick up the work where it was left.
- Planned uses of Codex: implementing roadmap items as small reviewed pull requests (spectator mode, state diffs,
  LiveKit integration tests), reviewing pull requests, expanding test coverage, and keeping the documentation in sync
  with the code. A human reviews and approves every change.

## 6. Goals

**Short term (0.2–0.3)**: spectators, smaller real-time messages, LiveKit tested end to end, browser tests on Linux CI,
teams and team voice channels, helpers for turns, cards and votes, a big-screen "TV" mode with phones as controllers.

**Long term**: persistence and horizontal scaling, accessibility review with screen readers, localisation of the UI
kit, publication on npm, and a small library of open-source party games built on the engine by the community.

## 7. Links

- Repository: https://github.com/crypteck59-fr/la-veillee-engine
- Release v0.1.0: https://github.com/crypteck59-fr/la-veillee-engine/releases/tag/v0.1.0
- Continuous integration: https://github.com/crypteck59-fr/la-veillee-engine/actions
- Demo: run locally with `npm start` (no public hosted demo yet)
