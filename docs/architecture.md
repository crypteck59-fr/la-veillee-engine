# Architecture

```
                 Browser                                         Node.js server
 ┌──────────────────────────────────────┐        ┌───────────────────────────────────────────────┐
 │ Game page (your HTML/JS)             │        │ Engine Core  (src/core)                        │
 │  ├─ UI kit (client/ui)  optional     │        │  HTTP: static files, /healthz, /_dev           │
 │  ├─ Renderer 3D (client/renderer)    │  JSON  │  WebSocket upgrade + origin check + heartbeat  │
 │  ├─ Avatar System (client/avatars)   │◄──────►│                                                │
 │  ├─ Animation System (client/anim.)  │   WS   │ Multiplayer (src/multiplayer)                  │
 │  ├─ Voice client (client/voice) ─────┼──┐     │  protocol · session tokens · rate limiting     │
 │  └─ EngineClient (client/engine-…)   │  │     │        │                                       │
 └──────────────────────────────────────┘  │     │ Room Manager (src/rooms)                       │
          ▲      WebRTC audio (P2P)         │     │  rooms · seats · reconnection · hosts · list   │
          └────────────────────────────────┘     │        │                                       │
          or LiveKit server (optional)            │ Game State Manager (src/state)                 │
                                                  │  lifecycle · phases · timers · ticks · views   │
                                                  │        │                                       │
                                                  │ Your game (defineGame, src/sdk)                │
                                                  │                                                │
                                                  │ Bot System (src/bots)  ── same protocol ──►    │
                                                  │ Voice System (src/voice): LiveKit tokens, ICE  │
                                                  │ Developer Tools (src/devtools): /_dev          │
                                                  └───────────────────────────────────────────────┘
```

## Modules

| Requested module | Where | Notes |
|---|---|---|
| Engine Core | `src/core/engine.js`, `static.js`, `config.js`, `logger.js` | Single entry point `createEngine()` |
| Multiplayer | `src/multiplayer/` | Transport-independent protocol: WebSocket clients and bots share `protocol.handle()` |
| Room Manager | `src/rooms/room-manager.js` | Public/private rooms, seat holding, host migration, debounced room-list push |
| Game State Manager | `src/state/game-session.js`, `timer.js` | One `GameSession` per room |
| Bot System | `src/bots/bot-manager.js` | In-process "connections" |
| Voice System | `src/voice/voice.js` + `client/voice/voice-client.js` | P2P mesh signalling relay; LiveKit token issuer |
| Developer Tools | `src/devtools/` | Dashboard + JSON API, token protected |
| Game SDK | `src/sdk/index.js` | `defineGame`, `GameError`, helpers |
| Renderer 3D | `client/renderer/` | Three.js r160, adaptive quality |
| Avatar System | `client/avatars/` | Procedural meshes, no asset files |
| Animation System | `client/animation/` | DOM-free, unit-tested in Node |

## Design decisions

1. **Authoritative server, per-player views.** The full game state lives on the server. After each change, every player
   receives `view(ctx, playerId)`. Hidden information (cards, roles, the quiz answer) can only leak if the game's
   `view()` puts it there. This is the model used by La Veillée's games, kept as is.
2. **Whole views instead of diffs.** Simple to write and to debug; fine for party games. Real-time games use
   `tickRate`: actions only mark the state as changed and views are sent at most `tickRate` times per second.
   Diffing/compression is on the roadmap.
3. **Signed identities.** The server issues `playerId.HMAC(playerId)` tokens. Reconnection requires the token, so
   knowing someone's id is not enough to take their seat. (La Veillée trusted a browser-generated id; changed here.)
4. **One active connection per player.** Opening the game on a second device or tab moves the player there
   (`replaced` sent to the old one). Simpler than La Veillée's multi-device system, which depended on its accounts.
5. **Bots through the protocol.** Bots are not special-cased in game code: they receive views and send actions through
   the same validation and rate limits. A bot cannot cheat because it cannot see more than a player.
6. **No build step, few dependencies.** Server: `ws`. Browser: plain ES modules, Three.js via an import map.
   Anyone can read and change the code without a toolchain.
7. **Synchronous actions.** Actions must not be `async`: the state cannot change between a check and its effect.
   Long work (AI calls, databases) should happen outside and come back with `ctx.markDirty()` or an action.
8. **In-memory rooms.** Rooms live in one Node.js process. Restarting the server ends running games. Horizontal scaling
   and persistence are out of scope for 0.1 (see the roadmap).

## What came from La Veillée, and what did not

Reused as ideas and rewritten (code originally written for La Veillée's owner, released here under MIT):
room codes, seat holding, pausable phase timers, per-player views, bots that play like humans, LiveKit JWT generation,
the WebRTC signalling relay, the adaptive 3D quality idea, the campfire night ambience.

Deliberately **not** included: user accounts, the TV/couch mode, the website's games (werewolf, quiz contents, card
games), its host character and voice recordings, its images, sounds, 3D models and texts, its AI integrations and any
configuration or data. The demo games and all assets were created for this repository.
