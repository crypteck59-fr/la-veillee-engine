import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startEngine, client, sleep } from "../helpers.js";
import lounge from "../../demos/games/lounge.js";
import quiz from "../../demos/games/quiz.js";
import board from "../../demos/games/four-in-a-row.js";
import plaza from "../../demos/games/plaza.js";

let engine;
before(async () => { engine = await startEngine([lounge, quiz, board, plaza], { lobbyHoldMs: 300, seatHoldMs: 600, hostGraceMs: 200, devToolsToken: "dev-token-for-tests" }); });
after(async () => { await engine.close(); });

test("hello issues a signed identity and sends home", async () => {
  const a = await client(engine);
  const home = a.wait("home");
  await a.hello();
  await home;
  assert.match(a.playerId, /^[a-z0-9]{12,32}$/);
  assert.ok(a.token.startsWith(a.playerId + "."));
  const w = a.messages.find((m) => m.type === "welcome");
  assert.equal(w.voice.mode, "p2p");
  assert.deepEqual(w.games.map((g) => g.id).sort(), ["four-in-a-row", "lounge", "plaza", "quiz"]);
  await a.close();
});

test("forged token gets a fresh identity", async () => {
  const a = await client(engine, { token: "abcdefabcdefabcdef.forgedsignature" });
  await a.hello();
  assert.notEqual(a.playerId, "abcdefabcdefabcdef");
  await a.close();
});

test("messages before hello are refused", async () => {
  const a = await client(engine);
  const e = a.wait("error");
  a.send({ type: "create", game: "lounge", name: "X" });
  assert.equal((await e).code, "no_hello");
  await a.close();
});

test("public and private rooms: create, list, join by code", async () => {
  const host = await (await client(engine)).hello();
  const watcher = await (await client(engine)).hello();
  const firstList = watcher.wait("rooms");
  watcher.send({ type: "list", game: "lounge", watch: true });
  await firstList;

  host.send({ type: "create", game: "lounge", name: "Alice", visibility: "public" });
  const v = (await host.waitView()).view;
  assert.equal(v.isHost, true);
  assert.equal(v.visibility, "public");
  assert.match(v.code, /^[A-HJKMNP-Z]{4}$/);

  const listed = await watcher.wait((m) => m.type === "rooms" && m.rooms.some((r) => r.code === v.code));
  const entry = listed.rooms.find((r) => r.code === v.code);
  assert.equal(entry.host, "Alice");
  assert.equal(entry.joinable, true);

  const priv = await (await client(engine)).hello();
  priv.send({ type: "create", game: "lounge", name: "Bob", visibility: "private" });
  const pv = (await priv.waitView()).view;
  await sleep(350);
  const lst = await new Promise((r) => { watcher.send({ type: "list", game: "lounge" }); watcher.wait("rooms").then(r); });
  assert.equal(lst.rooms.some((x) => x.code === pv.code), false, "private room must not be listed");

  const guest = await (await client(engine)).hello();
  guest.send({ type: "join", code: pv.code.toLowerCase(), name: "Bob" });
  const gv = (await guest.waitView((x) => x.players.length === 2)).view;
  assert.deepEqual(gv.players.map((p) => p.name), ["Bob", "Bob 2"], "duplicate names get a suffix");
  assert.equal(gv.isHost, false);

  const bad = guest.wait("error");
  guest.send({ type: "join", code: "ZZZZ", name: "x" });
  assert.equal((await bad).code, "not_found");
  for (const c of [host, watcher, priv, guest]) await c.close();
});

test("chat is sanitized, rate-limited and kept in history", async () => {
  const a = await (await client(engine)).hello();
  a.send({ type: "create", game: "lounge", name: "Ann" });
  const v = (await a.waitView()).view;
  const got = a.wait("chat");
  a.send({ type: "chat", text: "  hello\u0007 <b>world</b>  " });
  assert.equal((await got).message.text, "hello <b>world</b>", "control chars removed; HTML is escaped by clients");
  for (let i = 0; i < 8; i++) a.send({ type: "chat", text: "spam " + i });
  const err = await a.wait((m) => m.type === "error" && m.code === "rate_limited");
  assert.ok(err);
  const b = await (await client(engine)).hello();
  const hist = b.wait("chat-history");
  b.send({ type: "join", code: v.code, name: "Ben" });
  const h = await hist;
  assert.ok(h.messages.length >= 1 && h.messages[0].text.startsWith("hello"));
  await a.close(); await b.close();
});

test("only the host can start, change settings or kick", async () => {
  const host = await (await client(engine)).hello();
  host.send({ type: "create", game: "quiz", name: "Host" });
  const { code } = (await host.waitView()).view;
  const guest = await (await client(engine)).hello();
  guest.send({ type: "join", code, name: "Guest" });
  await guest.waitView();
  for (const type of ["start", "settings", "kick", "pause", "restart", "addBots"]) {
    const e = guest.wait("error");
    guest.send({ type, settings: { questions: 10 }, playerId: host.playerId });
    assert.equal((await e).code, "not_host", type);
  }
  host.send({ type: "settings", settings: { questions: 10, seconds: 999, hack: true } });
  const sv = (await host.waitView((x) => x.settings.questions === 10)).view;
  assert.equal(sv.settings.seconds, 60, "clamped to max");
  assert.equal("hack" in sv.settings, false);
  const kicked = guest.wait((m) => m.type === "left");
  host.send({ type: "kick", playerId: guest.playerId });
  assert.equal((await kicked).reason, "kicked");
  await host.close(); await guest.close();
});

test("disconnect keeps the seat; reconnect with token resumes the room", async () => {
  const a = await (await client(engine)).hello();
  a.send({ type: "create", game: "lounge", name: "Alice" });
  const { code } = (await a.waitView()).view;
  const b = await (await client(engine)).hello();
  b.send({ type: "join", code, name: "Bob" });
  await b.waitView((v) => v.players.length === 2);
  const token = b.token, id = b.playerId;
  const offline = a.waitView((v) => v.players.find((p) => p.id === id)?.connected === false);
  await b.drop();
  await offline;
  const b2 = await client(engine, { token });
  await b2.hello();
  assert.equal(b2.playerId, id, "same identity");
  const back = (await b2.waitView()).view;
  assert.equal(back.code, code, "back in the same room automatically");
  assert.ok(back.players.find((p) => p.id === id).connected);
  await a.close(); await b2.close();
});

test("seat is released after the hold delay; host moves to another player", async () => {
  const a = await (await client(engine)).hello();
  a.send({ type: "create", game: "lounge", name: "HostA" });
  const { code } = (await a.waitView()).view;
  const b = await (await client(engine)).hello();
  b.send({ type: "join", code, name: "B" });
  await b.waitView((v) => v.players.length === 2);
  await a.drop();
  const promoted = await b.waitView((v) => v.isHost, 2000);
  assert.equal(promoted.view.hostId, b.playerId);
  const gone = await b.waitView((v) => v.players.length === 1, 2000);
  assert.ok(gone);
  await b.close();
});

test("a second connection of the same player replaces the first", async () => {
  const a = await (await client(engine)).hello();
  a.send({ type: "create", game: "lounge", name: "Solo" });
  await a.waitView();
  const replaced = a.wait("replaced");
  const a2 = await client(engine, { token: a.token });
  await a2.hello();
  await replaced;
  assert.equal((await a2.waitView()).view.players.length, 1);
  await a2.close();
});

test("full quiz game with bots: phases, hidden answer, scores, end", async () => {
  const h = await (await client(engine)).hello();
  h.send({ type: "create", game: "quiz", name: "Quizzer", settings: { questions: 5, seconds: 5 } });
  await h.waitView();
  h.send({ type: "addBots", count: 2 });
  await h.waitView((v) => v.players.length === 3);
  h.send({ type: "start" });
  const q = (await h.waitView((v) => v.phase === "question")).view;
  assert.equal(q.view.number, 1);
  assert.equal("correct" in q.view, false, "answer is hidden during the question");
  let answered = 0;
  const seen = new Set();
  // play every question: always answer 0
  while (true) {
    const v = (await h.waitView((x) => (x.phase === "question" && !seen.has(x.view.number)) || x.status === "ended", 15000)).view;
    if (v.status === "ended") {
      assert.equal(v.results.ranking.length, 3);
      assert.ok(v.players.some((p) => p.isBot));
      break;
    }
    seen.add(v.view.number);
    h.send({ type: "action", name: "answer", data: { choice: 0 } });
    const r = (await h.waitView((x) => x.phase === "reveal", 8000)).view;
    assert.ok(Number.isInteger(r.view.correct));
    assert.equal(r.view.picks[h.playerId], 0);
    answered++;
  }
  assert.equal(answered, 5);
  await h.close();
});

test("four in a row: turns are enforced, bot opponent plays, game ends", async () => {
  const h = await (await client(engine)).hello();
  h.send({ type: "create", game: "four-in-a-row", name: "Human", settings: { turnSeconds: 5 } });
  await h.waitView();
  h.send({ type: "addBots", count: 1 });
  await h.waitView((v) => v.players.length === 2);
  const full = h.wait("error");
  h.send({ type: "addBots", count: 1 });
  assert.match((await full).message, /No room/);
  h.send({ type: "start" });
  let v = (await h.waitView((x) => x.status === "playing")).view;
  let guard = 0;
  while (v.status === "playing" && guard++ < 60) {
    if (v.view.turn === v.view.mySeat) {
      const col = [3, 2, 4, 1, 5, 0, 6].find((c) => v.view.grid[0][c] === null);
      h.send({ type: "action", name: "drop", data: { col } });
      v = (await h.waitView((x) => x.status !== "playing" || x.view.turn !== x.view.mySeat, 5000)).view;
    } else {
      const e = h.wait("error");
      h.send({ type: "action", name: "drop", data: { col: 0 } });
      assert.match((await e).message, /not your turn/);
      v = (await h.waitView((x) => x.status !== "playing" || x.view.turn === x.view.mySeat, 5000)).view;
    }
  }
  assert.equal(v.status, "ended");
  assert.ok(v.results.winner || v.results.draw);
  h.send({ type: "restart" });
  assert.equal((await h.waitView((x) => x.status === "lobby")).view.players.length, 2);
  await h.close();
});

test("plaza: real-time movement is server-authoritative and clamped", async () => {
  const a = await (await client(engine)).hello();
  a.send({ type: "create", game: "plaza", name: "Walker" });
  const v0 = (await a.waitView((v) => v.status === "playing")).view;
  assert.ok(v0.view.avatars[a.playerId]);
  a.send({ type: "action", name: "moveTo", data: { x: 1000, z: 0 } });
  const moving = await a.waitView((v) => v.view.avatars[a.playerId].moving, 2000);
  assert.ok(moving);
  await sleep(100);
  const st = engine.rooms.get(v0.code).session.state.avatars[a.playerId];
  assert.ok(Math.hypot(st.tx, st.tz) <= 13.0001, "target clamped to plaza radius");
  a.send({ type: "action", name: "moveTo", data: { x: "NaN", z: {} } });
  await sleep(100);
  const st2 = engine.rooms.get(v0.code).session.state.avatars[a.playerId];
  assert.ok(Number.isFinite(st2.tx) && Number.isFinite(st2.tz));
  await a.close();
});

test("voice: join/leave state and WebRTC signalling only between voice members", async () => {
  const a = await (await client(engine)).hello();
  a.send({ type: "create", game: "lounge", name: "A" });
  const { code } = (await a.waitView()).view;
  const b = await (await client(engine)).hello();
  b.send({ type: "join", code, name: "B" });
  await b.waitView((v) => v.players.length === 2);
  const c = await (await client(engine)).hello();
  c.send({ type: "join", code, name: "C" });
  await c.waitView((v) => v.players.length === 3);
  a.send({ type: "voice", action: "join" });
  b.send({ type: "voice", action: "join" });
  await a.wait((m) => m.type === "voice-state" && m.members.length === 2);
  a.send({ type: "rtc", to: b.playerId, data: { sdp: "offer" } });
  const got = await b.wait("rtc");
  assert.equal(got.from, a.playerId);
  a.send({ type: "rtc", to: c.playerId, data: { sdp: "offer" } }); // C is not in voice
  await sleep(150);
  assert.equal(c.messages.some((m) => m.type === "rtc"), false);
  b.send({ type: "voice", action: "leave" });
  await a.wait((m) => m.type === "voice-state" && m.members.length === 1);
  for (const x of [a, b, c]) await x.close();
});

test("security: bad JSON, unknown types, oversized payloads and foreign origins", async () => {
  const a = await (await client(engine)).hello();
  a.ws.send("{not json");
  const e = a.wait("error");
  a.send({ type: "nope" });
  assert.equal((await e).code, "unknown_type");
  const closed = new Promise((r) => a.ws.once("close", (code) => r(code)));
  a.ws.send(JSON.stringify({ type: "chat", text: "x".repeat(20000) }));
  assert.equal(await closed, 1009, "payload over 16 KB closes the socket");
  await assert.rejects(client(engine, { origin: "https://evil.example" }));
  const ok = await client(engine, { origin: `http://127.0.0.1:${engine.port}` });
  await ok.close();
});

test("rate limiting kicks in on floods", async () => {
  const a = await (await client(engine)).hello();
  for (let i = 0; i < 150; i++) a.send({ type: "ping", t: i });
  await a.wait((m) => m.type === "error" && m.code === "rate_limited");
  await a.close();
});

test("dev tools: disabled without token, protected, can add bots", async () => {
  const base = `http://127.0.0.1:${engine.port}`;
  assert.equal((await fetch(base + "/_dev/api/stats")).status, 401);
  assert.equal((await fetch(base + "/_dev/api/stats", { headers: { "X-Dev-Token": "wrong-token-123" } })).status, 401);
  const stats = await (await fetch(base + "/_dev/api/stats", { headers: { "X-Dev-Token": "dev-token-for-tests" } })).json();
  assert.equal(stats.version, "0.1.0");
  const h = await (await client(engine)).hello();
  h.send({ type: "create", game: "quiz", name: "Dev" });
  const { code } = (await h.waitView()).view;
  const r = await fetch(`${base}/_dev/api/rooms/${code}/bots`, { method: "POST", headers: { "X-Dev-Token": "dev-token-for-tests" }, body: JSON.stringify({ count: 2 }) });
  assert.deepEqual(await r.json(), { added: 2 });
  await h.waitView((v) => v.players.length === 3);
  const page = await fetch(`${base}/_dev?token=dev-token-for-tests`);
  assert.match(await page.text(), /Developer tools/);
  await h.close();
});

test("static files: engine client is served, traversal is blocked", async () => {
  const base = `http://127.0.0.1:${engine.port}`;
  const r = await fetch(base + "/engine/engine-client.js");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type"), /javascript/);
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  assert.equal((await fetch(base + "/engine/..%2f..%2fpackage.json")).status, 404);
  assert.equal((await fetch(base + "/vendor/three/three.module.js")).status, 200);
  assert.equal((await fetch(base + "/healthz")).status, 200);
});

test("empty rooms are closed when the last human leaves", async () => {
  const a = await (await client(engine)).hello();
  a.send({ type: "create", game: "quiz", name: "Last" });
  const { code } = (await a.waitView()).view;
  a.send({ type: "addBots", count: 2 });
  await a.waitView((v) => v.players.length === 3);
  a.send({ type: "leave" });
  await a.wait("home");
  await sleep(50);
  assert.equal(engine.rooms.get(code), null);
  await a.close();
});
