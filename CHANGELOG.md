# Changelog

All notable changes to this project are documented here. Format: [Keep a Changelog](https://keepachangelog.com),
versioning: [SemVer](https://semver.org).

## [Unreleased]

## [0.1.0] — 2026-12-19

First public version.

### Added
- Engine Core: HTTP + WebSocket server, static files, origin check, `/healthz`, `.env` support.
- Multiplayer protocol with signed session tokens, rate limiting, heartbeats, payload limit.
- Room Manager: 4-letter codes, public room list with live updates, private rooms, host controls (start, settings,
  pause, kick, bots, restart), host migration, seat holding and automatic reconnection.
- Game State Manager: lifecycle, phases with pausable timers, real-time tick loop, per-player views, settings schema.
- Bot System: in-process bots using the normal protocol.
- Voice: peer-to-peer WebRTC signalling relay and LiveKit token generation; browser voice client.
- Developer Tools dashboard at `/_dev` (token protected).
- Browser SDK (`EngineClient`), UI kit, Three.js renderer with adaptive quality, procedural avatars, animation system.
- Demos: Lounge, Plaza, Four in a Row, Night Quiz; example: Coin Flip.
- Tests: unit, integration (real sockets), browser end-to-end (Edge/Chrome), load test; secret and licence checks; CI workflow.
