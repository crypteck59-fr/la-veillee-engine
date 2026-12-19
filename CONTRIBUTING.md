# Contributing

Thank you for your interest! La Veillée Engine is a small project; contributions of all sizes are welcome.

## Getting started

```bash
git clone https://github.com/crypteck59-fr/la-veillee-engine.git
cd la-veillee-engine
npm install
npm test
npm start   # demos on http://127.0.0.1:3000
```

## Ground rules

- **Server authority**: never trust data from clients. Validate types, clamp numbers, check phase and turn.
- **Hidden information stays on the server**: a game's `view()` decides what each player sees.
- **No secrets** (keys, passwords, tokens, personal data) in code, tests, docs or commits. `npm run check:secrets` must pass.
- **Assets** must be original or under a licence that allows redistribution (MIT, CC0, CC-BY with credit in
  `assets/CREDITS.md`). No content taken from existing games, films or brands.
- **Accessibility** in demo pages: keyboard usable, visible focus, readable contrast, `prefers-reduced-motion` respected.
- **No build step**: browser code is plain ES modules. Keep dependencies minimal and permissively licensed
  (`npm run check:licenses`).

## Code style

ES modules, 2-space indentation, double quotes, semicolons, English names and comments. Small focused functions.
Comment the *why*, not the *what*.

## Tests

- Unit tests: `test/unit/` (`node:test`).
- Integration tests: `test/integration/`, with real WebSocket clients (`test/helpers.js`).
- Browser tests: `npm run test:e2e` (Edge or Chrome installed locally; uses `playwright-core`, downloads nothing).
- Every bug fix comes with a test that failed before the fix.

## Pull requests

1. One topic per pull request, with a clear description of what and why.
2. `npm test`, `npm run check:secrets` and `npm run check:licenses` pass.
3. Update `CHANGELOG.md` (section *Unreleased*) and the docs when behaviour changes.
4. By contributing, you agree that your contribution is licensed under the MIT licence.

## AI coding agents

Instructions for AI agents (OpenAI Codex, Claude Code…) are in `AGENTS.md` / `CLAUDE.md`. The same rules apply to
human and AI contributions; a human reviews every change before it is merged.
