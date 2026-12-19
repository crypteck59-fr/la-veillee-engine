# Analysis of the La Veillée components

Before writing the engine, the La Veillée website was read (read-only) to find what could be reused.
The website itself was **not modified**. Each component was kept, rewritten or excluded according to three questions:
is it relevant outside the website, does it work on its own, and can it legally be redistributed?

| Requested component | Where it lives in La Veillée | Decision in the engine |
|---|---|---|
| 3D rendering with Three.js | Three.js r160 copied into the site; scenes `clairiere.js` (werewolf clearing), `plateau.js` (quiz set), `sous-sol.js`, `accueil3d.js`; page integration `decor3d.js` | **Rewritten** as `client/renderer/`. Same Three.js version (r160), installed from npm instead of copied. The site's scenes are tied to its games and use 3D models whose licence is not recorded in the project, so they are **excluded**. The demo scenes are new and built entirely by code |
| Scenes and animations | Hand-written per-scene animations; quality levels and "device too slow" fallback in `decor3d.js`; measurement panel in `mesure.js` | **Rewritten** as `client/renderer/scene-kit.js` (lights, ground, sky, campfire, orbit camera) and `client/animation/` (tweens, easing, damping, procedural clips). The adaptive quality idea was kept: measure the frame rate, then lower the quality. The site's anonymous telemetry was **not** carried over |
| WebSocket multiplayer | `lib/salle.js`, shared by the site's games (`ws` library) | **Rewritten** as `src/multiplayer/` and `src/core/`. Same JSON-message model, plus several additions (see note 1) |
| Public and private rooms | 4-letter codes in `lib/salle.js`; room lists and accounts in the website | **Rewritten** as `src/rooms/`: codes, public list with live updates, private rooms. Accounts are **excluded**, because they are specific to the website |
| Player synchronisation | One view per player, sent after each change (`base()` + `view()` in `lib/salle.js`); multi-device handling in `lib/appareils.js` | **Kept and rewritten**: per-player views, plus an optional real-time tick (new). The multi-device system depends on the site's accounts and couch mode, so it was **replaced** by "one active connection per player" |
| Avatars | No avatar system in the site. Its 3D scenes use characters made from glTF models (`static/3d/modeles/`) | **New**: procedural avatars in `client/avatars/`, which need no model files. The site's glTF models are **excluded** (licence not documented in the project) |
| Bots | `bots/index.js` (fake players over a real socket) and one strategy file per game | **Kept as an idea and rewritten** as `src/bots/`. Bots receive exactly what a human sees. They now run in-process, but still go through the same protocol code. The site's per-game strategies are **excluded**, because its games are not part of the engine |
| LiveKit voice | Token generation in `lib/livekit.js`; peer-to-peer and LiveKit voice in `commun/vocal.js`, with the LiveKit client bundled | **Rewritten**: `src/voice/voice.js` (JWT tokens and ICE configuration) and `client/voice/voice-client.js` (peer-to-peer mesh, LiveKit loaded from the npm package). Noise suppression and the site's voice effects are **excluded** |
| Game phases | Pausable timer and pause/resume in `lib/salle.js`; each game's phases in its `moteur.js` | **Kept and rewritten** as `src/state/` (lifecycle, phases, pausable timers, settings schema) |
| Admin and test tools | `/admin` page in `server.js`; separate "Admin des Veillées" app; bots launched through `POST /admin/bots`; Playwright tests run by hand | **Rewritten** as a small token-protected `/_dev` dashboard, plus a test suite: unit, integration, browser and load tests. Account management, invitations, AI agents and Docker control are **excluded** |
| PC / mobile / tablet optimisation | Couch mode with phones as controllers; TV quality settings (`tv-qualite.js`); low-power fallback; responsive layouts | **Partly kept**: adaptive 3D quality, pausing when the tab is hidden, a responsive UI kit, touch controls (tap to move, pinch to zoom) and `prefers-reduced-motion`. The couch/TV mode is **not included** (it is on the roadmap) |

**Note 1 — additions to the multiplayer layer:**
- signed identities, instead of browser-chosen ids;
- an origin check;
- heartbeats;
- payload limits;
- a token-bucket rate limiter.

## Content that is never included

None of the website's own content is included:
- its games (werewolf, quizzes, card games), the quiz questions and the host character "Braise";
- all voice recordings (ElevenLabs or locally generated);
- its sounds, including those under CC-BY-SA;
- its images and 3D models;
- its texts and its configuration;
- player data, and anything tied to the owner's private infrastructure.

The only assets in this repository were created for it. They are listed in `assets/CREDITS.md`.
