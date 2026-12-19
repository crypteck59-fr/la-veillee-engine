import { test } from "node:test";
import assert from "node:assert/strict";
import { PhaseTimer } from "../../src/state/timer.js";
import { GameSession } from "../../src/state/game-session.js";
import { defineGame, createLogger } from "../../src/index.js";
import { dropRow, winningLine, chooseColumn, COLS, ROWS } from "../../demos/games/four-in-a-row.js";
import { sleep } from "../helpers.js";

test("phase timer fires, pauses and resumes", async () => {
  let fired = 0;
  const t = new PhaseTimer();
  t.start(80, () => fired++);
  assert.ok(t.describe().remaining <= 80);
  await sleep(30);
  t.pause();
  const left = t.describe().remaining;
  assert.ok(left > 20 && left <= 60, "remaining " + left);
  await sleep(100);
  assert.equal(fired, 0, "paused timer must not fire");
  t.resume();
  await sleep(left + 40);
  assert.equal(fired, 1);
  assert.equal(t.describe(), null);
});

function fakeRoom(n = 2) {
  const players = new Map();
  for (let i = 0; i < n; i++) players.set("p" + i, { id: "p" + i, name: "P" + i, isBot: false, connected: true, score: 0 });
  return { code: "ABCD", hostId: "p0", visibility: "private", players, voice: new Set() };
}

test("game session: lifecycle, actions, views and hidden state", () => {
  let broadcasts = 0;
  const game = defineGame({
    id: "secret", minPlayers: 2,
    setup: () => ({ secret: "s3cr3t-answer", guesses: {} }),
    actions: { guess(ctx, id, d) { if (ctx.status !== "playing") ctx.reject("not now"); ctx.state.guesses[id] = d.n; if (d.n === "s3cr3t-answer" && ctx.state.secret === d.n) { ctx.addScore(id, 10); ctx.end({ winner: id }); } } },
    view: (ctx, id) => ({ mine: ctx.state.guesses[id] ?? null }),
  });
  const room = fakeRoom(2);
  const s = new GameSession(game, room, { broadcast: () => broadcasts++, sendTo() {}, sendAll() {}, log: createLogger("silent") });
  assert.equal(s.status, "lobby");
  assert.throws(() => s.act("p0", "guess", { n: 1 }), /not now/);
  s.start();
  assert.equal(s.status, "playing");
  assert.throws(() => s.act("p0", "nope", {}), /Unknown action/);
  assert.throws(() => s.act("p0", "__proto__", {}), /Unknown action/);
  s.act("p1", "guess", { n: 7 });
  const v = s.viewFor("p1");
  assert.equal(v.view.mine, 7);
  assert.equal(JSON.stringify(v).includes("s3cr3t"), false, "secret must never be in a view");
  s.act("p0", "guess", { n: "s3cr3t-answer" });
  assert.equal(s.status, "ended");
  assert.equal(s.viewFor("p0").results.winner, "p0");
  assert.equal(room.players.get("p0").score, 10);
  s.restart();
  assert.equal(s.status, "lobby");
  assert.equal(room.players.get("p0").score, 0);
  assert.ok(broadcasts >= 4);
});

test("game session: min players and pause", () => {
  const game = defineGame({ id: "pausable", minPlayers: 3, actions: { a() {} } });
  const s = new GameSession(game, fakeRoom(2), { broadcast() {}, sendTo() {}, sendAll() {}, log: createLogger("silent") });
  assert.throws(() => s.start(), /At least 3/);
  const s2 = new GameSession(defineGame({ id: "p2", actions: { a() {} } }), fakeRoom(1), { broadcast() {}, sendTo() {}, sendAll() {}, log: createLogger("silent") });
  s2.start();
  s2.togglePause("p0");
  assert.throws(() => s2.act("p0", "a"), /paused/);
  s2.togglePause("p0");
  s2.act("p0", "a");
});

test("four in a row: drop, win detection and bot choices", () => {
  const g = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  assert.equal(dropRow(g, 3), ROWS - 1);
  for (let c = 0; c < 3; c++) g[ROWS - 1][c] = 0;
  assert.equal(chooseColumn(g, 0), 3, "bot takes the win");
  assert.equal(chooseColumn(g, 1), 3, "bot blocks the win");
  g[ROWS - 1][3] = 0;
  assert.equal(winningLine(g, ROWS - 1, 3).length, 4);
  const d = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  d[5][0] = 1; d[4][1] = 1; d[3][2] = 1; d[2][3] = 1;
  assert.ok(winningLine(d, 2, 3), "diagonal win");
  const full = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
  assert.equal(dropRow(full, 0), -1);
});
