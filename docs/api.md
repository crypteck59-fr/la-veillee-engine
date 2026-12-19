# API reference (v0.1.0)

- [Server: `createEngine`](#server-createengine)
- [Game definition: `defineGame`](#game-definition-definegame)
- [Game context `ctx`](#game-context-ctx)
- [The view sent to players](#the-view-sent-to-players)
- [Bots](#bots)
- [Wire protocol](#wire-protocol)
- [Browser SDK: `EngineClient`](#browser-sdk-engineclient)
- [UI kit](#ui-kit)
- [Voice client](#voice-client)
- [3D toolkit](#3d-toolkit)
- [Helpers](#helpers)

## Server: `createEngine`

```js
import { createEngine } from "la-veillee-engine";
const engine = createEngine(options);
await engine.listen(port, host);   // -> { port, url }
await engine.close();
```

| Option | Default | Meaning |
|---|---|---|
| `games` | `[]` | Game definitions (plain objects or `defineGame()` results) |
| `static` | `[]` | `[{ prefix: "/", dir: "public" }]` folders to serve |
| `secret` | random | Signs session tokens (≥ 16 chars to be used) |
| `devToolsToken` | `""` | Enables `/_dev` when ≥ 8 chars |
| `voice` | `{}` | `{ livekit: { url, apiKey, apiSecret }, stunUrls, turnUrls, turnUsername, turnCredential }` |
| `allowedOrigins` | same host | Origins allowed to open a WebSocket |
| `lobbyHoldMs` | `30000` | Seat kept for a disconnected player in the lobby |
| `seatHoldMs` | `120000` | Seat kept during a game |
| `hostGraceMs` | `15000` | Delay before an offline host is replaced |
| `maxRooms` | `500` | Room limit |
| `maxPayloadKB` | `16` | Largest accepted message (bigger closes the socket) |
| `heartbeatMs` | `30000` | Ping interval; dead connections are dropped |
| `wsPath` | `/ws` | WebSocket path |
| `logger` / `logLevel` | console / `info` | Custom logger `{ debug, info, warn, error }` or level |

Built-in routes: `GET /healthz`, `/engine/*` (browser SDK), `/vendor/three/*`, `/vendor/livekit-client/*` (if installed), `/_dev*`.

`engine` also exposes: `rooms` (RoomManager), `bots` (BotManager), `stats()`, `mount(prefix, dir)`,
`route(method, path, handler)` for extra HTTP endpoints, `server` (Node `http.Server`), `counters`.

`configFromEnv()` and `loadDotEnv(file)` read the variables described in [installation.md](installation.md).

## Game definition: `defineGame`

```js
defineGame({
  id: "my-game",            // required, /^[a-z][a-z0-9-]{0,39}$/
  name: "My Game",
  minPlayers: 1, maxPlayers: 8,
  allowLateJoin: false,     // join (and add bots) while playing
  autoStart: false,         // start as soon as minPlayers are in (social rooms, real-time worlds)
  maxBots: maxPlayers - 1,
  endWhenTooFew: true,      // end the game if players drop below minPlayers
  settings: { rounds: { type: "number", min: 1, max: 10, default: 3, label: "Rounds" },
              mode: { type: "select", options: ["easy", "hard"], default: "easy" },
              timer: { type: "boolean", default: true } },
  tickRate: undefined,      // 1–60: real-time loop

  setup(ctx) { return initialState; },   // room creation, settings change, restart
  start(ctx) { },                        // host pressed Start
  actions: { name(ctx, playerId, data) { } },  // synchronous; throw ctx.reject("msg") to refuse
  view(ctx, playerId) { return {...}; }, // what this player may see (default: whole state — avoid for hidden info)
  tick(ctx, dt) { },                     // real-time step, dt in seconds
  onJoin(ctx, player) { }, onLeave(ctx, player) { }, onReconnect(ctx, player) { },
  onPause(ctx, paused) { },
  bot(view, api) { },                    // enables bots for this game
});
```

`defineGame` throws a `TypeError` with an explanation when something is wrong.
Settings sent by the host are validated against the schema (unknown keys ignored, numbers clamped and rounded unless
`integer: false`).

## Game context `ctx`

| Member | Description |
|---|---|
| `ctx.state` | Your game state (read/write; you may replace it) |
| `ctx.settings` | Current validated settings |
| `ctx.status` | `"lobby"`, `"playing"` or `"ended"` |
| `ctx.phase` | Current phase name (`"lobby"`, `"playing"`, your phases, `"ended"`) |
| `ctx.room` | `{ code, hostId, visibility }` |
| `ctx.players` | `[{ id, name, isBot, connected, score }]` in join order |
| `ctx.player(id)` | One player or `null` |
| `ctx.setPhase(name, { duration, onEnd })` | Change phase; with `duration` (seconds) `onEnd(ctx)` runs when time is up |
| `ctx.setTimer(seconds, onEnd)` / `ctx.clearTimer()` / `ctx.timeLeft()` | Timer without phase change |
| `ctx.addScore(id, n)` / `ctx.setScore(id, n)` | Scores shown in every view |
| `ctx.end(results)` | End the game; `results` is sent to everyone |
| `ctx.sendTo(id, event, data)` / `ctx.sendAll(event, data)` | Extra messages (`{ type: "event", event, data }`) |
| `ctx.markDirty()` | Ask for a broadcast (changes made outside actions/timers) |
| `ctx.reject(message)` | Throw a `GameError` shown to the acting player |
| `ctx.random` | `int(max)`, `pick(array)`, `shuffle(array)` (crypto-based) |
| `ctx.log` | Logger |

Timers are paused by the host's Pause and resumed where they stopped. Actions are refused while paused.

## The view sent to players

Every `view` message contains engine data plus your `view()` result:

```js
{ code, game, gameName, visibility, status, phase, you, isHost, hostId, minPlayers, maxPlayers, canAddBots,
  players: [{ id, name, isBot, connected, score, isHost }], settings, settingsSchema,
  timer: { endsAt, duration, paused, remaining } | null, paused: { by, since } | null,
  results, voice: [playerIds], now, view: { /* your game's view */ } }
```

`now` is the server clock: `EngineClient.timeLeft()` uses it to show correct countdowns on devices with a wrong clock.

## Bots

`bot(view, api)` is called with each new view a bot receives (bots cannot see more than humans).

| `api` member | Description |
|---|---|
| `api.act(name, data)` | Send an action (same validation as humans) |
| `api.chat(text)` | Send a chat message |
| `api.later(ms, fn)` | Run later (cancelled if the bot leaves) |
| `api.once(key, ms, fn)` | Run once per key (e.g. once per question) |
| `api.between(a, b)` | Random number in [a, b) — human-like delays |
| `api.memory` | Free object kept between calls |
| `api.id`, `api.name`, `api.view`, `api.random` | |

Bots are added by the host (`addBots`), by the developer tools, or in code: `engine.bots.add(room, count)`.
A room closes when its last human leaves; bots alone never keep a room open.

## Wire protocol

JSON messages over WebSocket (`/ws`). Every client message needs a `type`. Send `hello` first.

Client → server:

| type | fields | who |
|---|---|---|
| `hello` | `token?` | everyone, first message |
| `list` | `game?`, `watch?` (true = keep updated, false = stop) | |
| `create` | `game`, `name`, `visibility` (`"public"`/`"private"`), `settings?` | |
| `join` | `code`, `name` | |
| `leave` | | |
| `action` | `name`, `data` | room member |
| `chat` | `text` (≤ 300 chars, 1 message / 2 s sustained) | room member |
| `settings` | `settings` | host, lobby |
| `start` / `restart` / `pause` | | host |
| `kick` | `playerId` | host |
| `addBots` | `count` (1–10) / `removeBots` | host |
| `voice` | `action`: `"join"` / `"leave"` | room member |
| `rtc` | `to`, `data` (≤ 16 KB) | voice members only |
| `ping` | `t` | → `pong { t, now }` |

Server → client: `welcome { playerId, token, games, voice: { mode, iceServers }, now }`, `home`, `rooms { rooms }`,
`view { view }`, `chat-history { messages }`, `chat { message }`, `event { event, data }`, `voice-state { members }`,
`voice-livekit { url, room, token }`, `rtc { from, data }`, `left { reason }` (`left`/`kicked`/`timeout`/`empty`/...),
`replaced` (the same player connected elsewhere; the socket closes with code 4000), `error { code, message, re }`, `pong`.

Limits: 30 messages/s sustained per connection (bursts of 60), 16 KB per message, origin check, heartbeat every 30 s.

## Browser SDK: `EngineClient`

```js
import { EngineClient, tabStorage, escapeHtml } from "/engine/engine-client.js";
const client = new EngineClient({ game: "quiz", url, storage, storageKey });
client.on("view", (view) => {});   // also: home, rooms, chat, chat-history, error, event, status, welcome, left, voice-state, rtc, replaced
client.connect();
```

Methods: `create({ name, visibility, settings, game })`, `join(code, name)`, `leave()`, `listRooms({ game, watch })`,
`start()`, `restart()`, `pause()`, `settings(values)`, `kick(id)`, `addBots(n)`, `removeBots()`, `act(name, data)`,
`chat(text)`, `send(rawMessage)`, `timeLeft(view?)`, `player(id?)`, `disconnect()`.

Properties: `playerId`, `view`, `status` (`idle`/`connecting`/`open`/`closed`/`replaced`), `clockOffset`, `voiceConfig`, `games`.

Reconnection is automatic (exponential backoff up to 10 s). The token is stored in `localStorage` (or the storage you
pass); with the same token the player gets their seat back.

## UI kit

```js
import { createGameShell, toast } from "/engine/ui/kit.js";   // + <link rel="stylesheet" href="/engine/ui/kit.css">
const { client, voice } = createGameShell({ game, title, tagline, renderGame(view, element, ctx) {}, onLeaveRoom(ctx) {}, voice: true });
```

Provides the home screen (name, public rooms, create public/private, join by code, invitation links `?room=CODE`),
the room bar (code, invite, pause, leave, timer bar), lobby controls generated from the settings schema, player list
(online state, host crown, kick), chat and voice panel. Elements with `id="lve-timeleft"` inside your game area show the
seconds left.

## Voice client

```js
import { VoiceChat } from "/engine/voice/voice-client.js";
const voice = new VoiceChat(client);
voice.on("change", (state) => {});  // { active, muted, members, mode, error, connected }
await voice.join(); voice.toggleMute(); voice.leave();
```

## 3D toolkit

Use an import map so modules can `import * as THREE from "three"`:

```html
<script type="importmap">{ "imports": { "three": "/vendor/three/three.module.js" } }</script>
```

- `renderer/renderer.js`: `createRenderer({ THREE, canvas, quality: "auto"|"high"|"medium"|"low", background, fov, minFps, onQualityChange })`
  → `{ scene, camera, renderer, onFrame(fn), start(), stop(), setQuality(q), quality, fps, pick(x, y, objects), resize(), dispose() }`.
  Auto quality starts at `medium` on touch devices, `high` otherwise, and steps down after two 2-second windows below `minFps` (40).
  Rendering stops while the tab is hidden. Also `hasWebGL()`, `isTouchDevice()`, `QUALITY`.
- `renderer/scene-kit.js`: `addNightLights`, `createGround`, `createStars`, `createCampfire` (`userData.update(dt, t)`, `userData.setIntensity(0..1)`),
  `createOrbitCamera(camera, element, opts)` (drag, pinch, wheel; `target`, `update(dt)`, `wasDrag()`).
- `avatars/avatars.js`: `createAvatar(THREE, { name, color, isBot })`, `AvatarSystem(THREE, scene, { reducedMotion })` with
  `sync([{ id, name, x, z, ry, color, moving, emote, isBot, isMe }])`, `update(dt)`, `get(id)`, `clear()`.
- `animation/animation.js`: `Animator` (`tween(target, to, { duration, delay, easing, onUpdate, onComplete })`, `update(dt)`),
  `Easing`, `damp`, `dampAngle`, `Clips` (`idle`, `walk`, `wave`, `jump`), `prefersReducedMotion()`. Works without a browser.

## Helpers

From `la-veillee-engine`: `GameError`, `random`, `normalizeText`, `editDistance(a, b, cap)`, `sanitizeName`, `sanitizeText`,
`applySettings`, `defaultSettings`, `livekitToken({ apiKey, apiSecret, room, identity, name, ttlSeconds })`,
`createSessions(secret)`, `TokenBucket`, `RoomManager`, `GameSession`, `createLogger(level)`.
