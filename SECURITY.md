# Security policy

## Supported versions

| Version | Supported |
|---|---|
| 0.1.x | ✅ |

## Reporting a vulnerability

Please **do not open a public issue** for security problems. Use GitHub's private vulnerability reporting
("Security" tab → "Report a vulnerability") on the repository. We aim to answer within 7 days.
Please include the version, a description, steps to reproduce and the impact you expect.

## What the engine does

- Session tokens are signed with HMAC-SHA256 (`ENGINE_SECRET`); a player id alone cannot be used to take a seat.
- WebSocket connections from another web origin are refused by default (`allowedOrigins` to change it).
- Messages are limited to 16 KB, 30 messages/s per connection (bursts of 60), chat to 1 message every 2 s.
- Player names and chat are stripped of control characters; the UI kit escapes all text before display.
- Static files are served without directory listing and with path traversal protection; `X-Content-Type-Options: nosniff`,
  `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy` headers are set.
- Developer tools are disabled unless `DEV_TOOLS_TOKEN` (8+ characters) is set; the token is compared in constant time.
- Game state never leaves the server except through each game's `view()`.

## What you must do when you deploy

- Set a long random `ENGINE_SECRET` and keep `.env` out of version control (it is in `.gitignore`).
- Serve over **HTTPS** (needed for microphones anyway) behind a reverse proxy.
- Keep `DEV_TOOLS_TOKEN` private, or leave it empty in production.
- Review your own games: validation of action data is the game author's responsibility.
- Peer-to-peer voice reveals players' IP addresses to each other (inherent to WebRTC). Use LiveKit or a TURN relay
  if that matters for your players.

## Known limitations (0.1)

- No Content-Security-Policy header is set by default (the demo pages use inline import maps).
- Rooms are in memory: no persistence, no protection against a single client opening many connections from many IPs
  (put a reverse proxy with connection limits in front for public deployments).
