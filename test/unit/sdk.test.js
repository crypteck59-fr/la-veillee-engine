import { test } from "node:test";
import assert from "node:assert/strict";
import { defineGame, applySettings, normalizeText, editDistance, sanitizeName, sanitizeText, random, TokenBucket, createSessions, livekitToken } from "../../src/index.js";
import { createHmac } from "node:crypto";

test("defineGame fills defaults and validates", () => {
  const g = defineGame({ id: "demo", actions: { go() {} } });
  assert.equal(g.name, "demo");
  assert.equal(g.minPlayers, 1);
  assert.equal(g.maxPlayers, 8);
  assert.equal(typeof g.view, "function");
  assert.ok(Object.isFrozen(g));
  assert.throws(() => defineGame({ id: "Bad Id" }), /game.id/);
  assert.throws(() => defineGame({ id: "x", minPlayers: 3, maxPlayers: 2 }), /maxPlayers/);
  assert.throws(() => defineGame({ id: "x", actions: { go: 1 } }), /action go/);
  assert.throws(() => defineGame({ id: "x", settings: { a: { type: "color", default: 1 } } }), /setting a/);
  assert.throws(() => defineGame({ id: "x", tickRate: 500 }), /tickRate/);
});

test("applySettings keeps only valid values", () => {
  const schema = { n: { type: "number", min: 1, max: 10, default: 5 }, b: { type: "boolean", default: false }, s: { type: "select", options: ["a", "b"], default: "a" } };
  const cur = { n: 5, b: false, s: "a" };
  assert.deepEqual(applySettings(schema, cur, { n: 99, b: true, s: "b", evil: 1 }), { n: 10, b: true, s: "b" });
  assert.deepEqual(applySettings(schema, cur, { n: "abc", b: "yes", s: "z" }), cur);
  assert.deepEqual(applySettings(schema, cur, { n: 3.6 }), { ...cur, n: 4 });
  assert.deepEqual(applySettings(schema, cur, null), cur);
});

test("text helpers", () => {
  assert.equal(normalizeText("  Éléphant d’Afrique! "), "elephant d afrique");
  assert.equal(editDistance("kitten", "sitting"), 3);
  assert.equal(editDistance("abc", "abc"), 0);
  assert.equal(editDistance("a", "abcdefgh"), 4);
  assert.equal(sanitizeName("  <b>Al\u0000ice</b>   Smith  "), "bAlice/b Smith");
  assert.equal(sanitizeName("x".repeat(50)).length, 20);
  assert.equal(sanitizeText("hi\u0007 there"), "hi there");
});

test("random helpers stay in range and shuffle keeps elements", () => {
  for (let i = 0; i < 200; i++) { const n = random.int(5); assert.ok(n >= 0 && n < 5); }
  const a = [1, 2, 3, 4, 5, 6];
  assert.deepEqual(random.shuffle(a.slice()).sort(), a);
  assert.ok(a.includes(random.pick(a)));
});

test("token bucket limits bursts and refills", () => {
  let t = 0;
  const b = new TokenBucket(3, 1, () => t);
  assert.ok(b.take() && b.take() && b.take());
  assert.equal(b.take(), false);
  t += 1000;
  assert.equal(b.take(), true);
  assert.equal(b.take(), false);
});

test("session tokens cannot be forged", () => {
  const s = createSessions("a-very-long-secret-for-tests");
  const { playerId, token } = s.issue();
  assert.equal(s.verify(token), playerId);
  assert.equal(s.verify(playerId + ".forged"), null);
  assert.equal(s.verify("garbage"), null);
  assert.equal(s.verify(null), null);
  const other = createSessions("another-secret-of-enough-length");
  assert.equal(other.verify(token), null);
});

test("LiveKit token is a valid HS256 JWT with room grants", () => {
  const tok = livekitToken({ apiKey: "key", apiSecret: "secret", room: "lve-ABCD", identity: "p1", name: "Alice", now: 1000 });
  const [h, p, sig] = tok.split(".");
  assert.equal(sig, createHmac("sha256", "secret").update(h + "." + p).digest("base64url"));
  const payload = JSON.parse(Buffer.from(p, "base64url").toString());
  assert.equal(payload.iss, "key");
  assert.equal(payload.sub, "p1");
  assert.equal(payload.video.room, "lve-ABCD");
  assert.equal(payload.video.roomJoin, true);
  assert.ok(payload.exp > payload.nbf);
});
