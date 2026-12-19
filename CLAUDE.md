# CLAUDE.md — instructions for Claude Code

Same rules as `AGENTS.md` (read by OpenAI Codex and other agents). Keep both files identical in substance.
The owner is not a developer: explain changes simply, in French, when talking to them.

## Project
La Veillée Engine: an open-source modular multiplayer engine for social and party games
(Node.js server + plain ES-module browser client, Three.js for 3D). Signature: La Veillée Production.
Licence: MIT. Repository root = this folder.

## Hard rules
1. **Never touch the La Veillée website projects** (folders `Desktop\La veillée`, `Refonte loup garou`, the NAS, the beta or production).
   This engine is independent: it must never import from them or deploy to them.
2. **No secrets in the repository**: no API keys, passwords, tokens, personal e-mail addresses, personal data.
   Configuration goes in `.env` (ignored by git); document new variables in `.env.example` with empty values.
   Run `npm run check:secrets` before every commit.
3. **Only redistributable assets**: original work or assets under a licence that allows redistribution (MIT, CC0, CC-BY with credit in `assets/CREDITS.md`).
   No graphics, sounds, music, fonts or names taken from existing games or brands.
4. **Never invent features or test results.** Documentation describes what exists. If something is not tested, say so.
5. **Do not publish** (GitHub push, release, npm publish) without explicit approval from the owner.
6. Log every change in `SUIVI_DEVELOPPEMENT.md` (what, why, tests run, what remains) and in `CHANGELOG.md` for user-visible changes.
7. Make small, regular git commits with clear messages (English, imperative: "Add room list watcher").

## Commands
```bash
npm install            # dependencies (ws, three; livekit-client optional; playwright-core for e2e only)
npm start              # demo server on http://127.0.0.1:3000
npm test               # unit + integration tests (node:test, no browser needed)
npm run test:e2e       # browser tests (needs Edge or Chrome installed; uses playwright-core)
npm run perf           # load test (many simulated clients)
npm run check:secrets  # scan files and git history for secrets
npm run check:licenses # list dependency licences
npm run screenshots    # regenerate docs/screenshots (needs a browser)
```
Node.js 20 or newer. No build step: browser files are served as-is.

## Layout
| Path | Module |
|---|---|
| `src/core/` | Engine Core: HTTP server, static files, WebSocket upgrade, config, logger |
| `src/multiplayer/` | Multiplayer: protocol, session tokens, rate limiting |
| `src/rooms/` | Room Manager: codes, public/private rooms, seats, reconnection, hosts, room list |
| `src/state/` | Game State Manager: lifecycle, phases, pausable timers, real-time ticks, per-player views |
| `src/bots/` | Bot System: in-process bots using the normal protocol |
| `src/voice/` | Voice System (server): LiveKit tokens, P2P signalling config |
| `src/devtools/` | Developer Tools: `/_dev` dashboard (token protected) |
| `src/sdk/` | Game SDK: `defineGame`, `GameError`, helpers |
| `client/engine-client.js` | Browser SDK (connection, reconnection, helpers) |
| `client/renderer/` | Renderer 3D (Three.js wrapper, adaptive quality) |
| `client/avatars/` | Avatar System (procedural avatars, interpolation) |
| `client/animation/` | Animation System (tweens, easing, procedural clips) |
| `client/voice/` | Voice client (P2P WebRTC mesh, optional LiveKit) |
| `client/ui/` | Shared demo UI kit (brand styles, lobby, chat) |
| `demos/` | Demo server, demo games (`demos/games/`) and pages |
| `test/` | `unit/`, `integration/` (real WebSocket clients), `e2e/` (browser), `perf/` |
| `docs/` | Installation, first game guide, API, architecture |

## Code style
- ES modules, 2-space indentation, double quotes, semicolons. No transpiler, no framework.
- Code, comments and public docs in English. `README.fr.md` and `SUIVI_DEVELOPPEMENT.md` are in French.
- Server is authoritative: never trust client data (validate types, clamp numbers, check turn and phase).
- A game's full state never leaves the server; `view(ctx, playerId)` decides what each player sees.
- Escape every user-provided string before inserting it in HTML (`escapeHtml` in the client SDK).
- Accessibility in demo pages: visible focus, sufficient contrast, keyboard usable, `prefers-reduced-motion` respected.
- Add or update tests with every behaviour change. Integration tests use real sockets (`test/helpers.js`).

## Before you finish a task
1. `npm test` passes (and `npm run test:e2e` if you touched client or demo files and a browser is available).
2. `npm run check:secrets` is clean.
3. `SUIVI_DEVELOPPEMENT.md` and, if relevant, `CHANGELOG.md` and the docs are updated.
4. Commit.
