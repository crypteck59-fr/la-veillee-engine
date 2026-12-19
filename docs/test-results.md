# Test results

Measured on **19 December 2026** on the development machine: Windows 11 (x64), Node.js 26.13.1,
Microsoft Edge 159 (headless, through playwright-core). Numbers from other machines will differ.
Raw outputs are written to `test-results/` (ignored by git) when you run the commands yourself.

## Automated tests — `npm test`

34 tests, 34 passed, about 51 seconds (the quiz test plays five timed questions).

| File | Tests | What is covered |
|---|---|---|
| `test/unit/sdk.test.js` | 7 | `defineGame` validation, settings validation, text helpers, random helpers, rate limiter, session tokens (forgery refused), LiveKit JWT (signature and grants) |
| `test/unit/state.test.js` | 4 | Pausable timer, game lifecycle, actions, hidden state never in views, min players, pause, Four in a Row rules and bot choices |
| `test/unit/animation.test.js` | 4 | Easing, tweens, tween replacement, frame-rate independent damping |
| `test/integration/multiplayer.test.js` | 18 | Real WebSocket clients: identity, public/private rooms and live list, duplicate names, chat (sanitized, rate limited, history), host-only commands, settings clamping, kick, disconnect/reconnect with token, seat release after timeout, host migration, second connection replaces the first, full quiz with bots, Four in a Row against a bot with turn enforcement and restart, real-time Plaza with clamped movement, voice signalling only between voice members, invalid JSON, unknown types, 16 KB payload limit, foreign origin refused, flood rate limiting, developer tools protection and bot API, static files and path traversal, room closing when the last human leaves |
| `test/integration/example.test.js` | 1 | The Coin Flip example from the guide, end to end |

A flaky assertion was found and fixed during development (a test looked for the number 42 in a view that also
contains a timestamp). After the fix the unit file passed 10 runs out of 10.

## Browser tests — `npm run test:e2e`

8 checks, 8 passed (with `E2E_SCREENSHOTS=1`), real pages, real WebGL on the PC's graphics card:

1. Hub page loads with the logo and 4 demos, no console errors.
2. Quiz: player A creates a public room, player B sees it in the list and joins, a bot is added, 5 questions are
   played to the final ranking.
3. Four in a Row: 3D board renders, a game against the bot is played to the end, then restarted.
4. Plaza: the arrow key moves the avatar on the server (checked in the server state), 2 bots added through the
   developer tools API walk around.
5. Lounge: invitation link, chat (HTML is escaped), **voice chat connects peer-to-peer between two browsers**
   (Edge fake microphones), emote and campfire log.
6. Reconnection: reloading the page puts the player back in the same room.
7. Mobile layout (390×844, touch emulation): no horizontal scroll, the 3D canvas fits, tapping the ground works.
8. Screenshots of the hub and developer tools.

Frame rate in the Plaza test (3 avatars, shadows, quality "high"): **144 frames per second** in headless Edge on the
development PC. This says nothing about phones or tablets: they were only emulated (viewport and touch), not tested
on real devices.

The same browser tests also passed from a fresh `git clone` (7 checks, screenshots off).

## Load test — `npm run perf`

Clients and server run in the same Node.js process (so CPU and memory include the test clients). Half of the rooms
play the real-time Plaza (players keep walking), the other half chat and send emotes in a Lounge.
Then 25 % of the clients are dropped and reconnect with their tokens.

| Scenario | 100 rooms × 4 = 400 clients | 250 rooms × 4 = 1000 clients |
|---|---|---|
| All connected and in their rooms | 0.4 s | 0.9 s |
| Join time per client (median / p95) | 2.3 ms / 3.4 ms | 2.1 ms / 3.6 ms |
| Round trip under load (median / p95 / p99) | 3.8 / 10.1 / 35.1 ms | 15.4 / 25.0 / 96.3 ms |
| Messages sent by the server per second | 3 813 | 9 383 |
| Messages refused by rate limiting | 0 | 0 |
| Reconnection of 25 % of the clients (all back in their room) | 100 clients in 0.08 s | 250 clients in 0.25 s (18 connections refused by the OS and retried) |
| Peak memory (server + clients) | 227 MB | 418 MB |
| CPU (server + clients) | 21 % of one core | 49 % of one core |

## Clean install

From a fresh `git clone` into an empty folder: `npm ci` (19 packages), `npm test` (34/34), `npm start` (hub, demos,
Three.js and livekit-client served), browser tests (7/7). Minimal install `npm ci --omit=dev --omit=optional`
installs only `three` and `ws`; the server starts and the LiveKit route is simply absent.

## Security and licences

- `npm run check:secrets`: no secret, e-mail address, local path or private IP in the 88 files and in the git history.
  The scanner was checked against planted fake secrets (it found all 4).
- `npm run check:licenses`: 19 packages, all MIT, Apache-2.0, BSD-3-Clause or 0BSD.

## Continuous integration (GitHub Actions)

After publication (19 December 2026), the CI workflow passed on Ubuntu: `npm test`, secret scan and licence check on
Node.js 20, 22 and 24, and the browser tests in Chrome with software WebGL (about 10 frames per second there: no GPU).
The first run had one browser check failing on a 5-second wait, too short for software rendering; waits are now 20 s.

## Not tested yet

- macOS.
- Voice through a real LiveKit server; peer-to-peer voice across different networks (with or without TURN).
- Real phones and tablets (only emulated), Firefox and Safari.
