# Roadmap

Ideas, not promises. Priorities may change with feedback.

## 0.2 — solid foundations
- Spectators (read-only seats with a public view).
- State diffs or binary encoding for real-time games (smaller messages).
- Optional Content-Security-Policy for the demo pages (import maps moved to a file).
- Automatic retry of failed peer-to-peer voice connections; speaking indicators.
- Test LiveKit mode against a real LiveKit server and document a self-hosted setup.
- Run and document the browser tests on Linux CI.

## 0.3 — more game tools
- Teams and per-team voice channels (whispers / private rooms).
- Turn-order helper, hand-of-cards helper, voting helper (common in party games).
- Animated glTF avatars as an alternative to procedural ones (with a licence-checked asset pipeline).
- TV / big-screen mode: one shared screen, phones as controllers.

## Later
- Persistence adapter (resume rooms after a restart).
- Horizontal scaling (several processes, shared room directory).
- Accessibility review of the UI kit with screen readers.
- Localisation of the UI kit (French first).
- Publication on npm.
