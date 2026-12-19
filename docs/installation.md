# Installation

## Requirements

- **Node.js 20 or newer** (developed and tested with Node.js 26 on Windows 11; Linux CI runs Node 20, 22 and 24).
- A modern browser with WebGL for the 3D demos (Edge, Chrome, Firefox, Safari). Without WebGL the demos still work, without 3D.
- Optional: Microsoft Edge or Google Chrome for the browser tests (`npm run test:e2e`).

## Run the demos locally

```bash
git clone https://github.com/crypteck59-fr/la-veillee-engine.git
cd la-veillee-engine
npm install
npm start
```

Open <http://127.0.0.1:3000>. Each browser tab is a separate player (the demo pages keep one identity per tab).

`npm install` installs `ws` and `three` (runtime), `livekit-client` (optional, only used if you configure LiveKit) and
`playwright-core` (development only, browser tests; it does **not** download a browser).
Use `npm install --omit=dev --omit=optional` for the smallest installation.

## Configuration

Copy `.env.example` to `.env` and fill in what you need. Real environment variables take precedence over `.env`.

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `HOST` | `127.0.0.1` | `0.0.0.0` to accept other devices on your network |
| `ENGINE_SECRET` | random at each start | Signs session tokens. Set 32+ random characters so players keep their seat across restarts |
| `DEV_TOOLS_TOKEN` | empty (disabled) | Enables `/_dev`. At least 8 characters; open `/_dev?token=...` |
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | empty | All three set = voice through your LiveKit server |
| `STUN_URLS` | `stun:stun.l.google.com:19302` | STUN servers for peer-to-peer voice (comma separated) |
| `TURN_URLS`, `TURN_USERNAME`, `TURN_CREDENTIAL` | empty | TURN relay for peer-to-peer voice behind strict networks |

Generate a secret, for example: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

## Play on your local network

```bash
HOST=0.0.0.0 npm start          # macOS / Linux
$env:HOST="0.0.0.0"; npm start  # Windows PowerShell
```

Other devices open `http://<your-computer-ip>:3000`. Games, chat and 3D work over plain HTTP.
**Voice chat needs a secure context**: browsers only give microphone access on `https://` pages or on `localhost`.
For voice on other devices, put the server behind an HTTPS reverse proxy.

## HTTPS with a reverse proxy

Any reverse proxy that forwards WebSocket upgrades works. Example with [Caddy](https://caddyserver.com) (automatic certificates):

```
games.example.org {
    reverse_proxy 127.0.0.1:3000
}
```

The engine checks the `Origin` header of WebSocket connections: by default it accepts pages served from the same host.
If your pages are on another domain, pass `allowedOrigins: ["https://your-site.example"]` to `createEngine()`.

## Voice chat

- **Peer-to-peer (default)**: nothing to configure. Each player connects directly to every other player in voice
  (a "mesh"), so it suits small groups (about 6 people). Players behind strict firewalls may need a TURN server.
- **LiveKit**: for larger groups, run a [LiveKit](https://livekit.io) server (self-hosted or cloud) and set the three
  `LIVEKIT_*` variables. The engine generates access tokens; the browser loads `livekit-client` from
  `/vendor/livekit-client/` (installed as an optional dependency).
  Status: token generation is unit-tested; a connection to a real LiveKit server has **not** been tested yet in this project.

## Developer tools

Set `DEV_TOOLS_TOKEN` (8+ characters), restart, then open `http://127.0.0.1:3000/_dev?token=<token>`.
You can see every room, its players and game state, add or remove bots and close rooms.
Keep the token private: anyone who has it can see and close rooms.

## Using the engine in your own project

The package is not published on npm. Install it from the Git repository:

```bash
npm install github:crypteck59-fr/la-veillee-engine
```

Then `import { createEngine, defineGame } from "la-veillee-engine"`. See [first-game.md](first-game.md).

## Check an installation

```bash
npm test                # 34 tests, about 50 seconds (one test plays a full quiz with timers)
npm run check:secrets
npm run check:licenses
```
