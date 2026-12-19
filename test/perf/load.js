/**
 * Load test: many real WebSocket clients on one engine process.
 *   npm run perf                       # defaults: 100 rooms x 4 players
 *   ROOMS=200 PER_ROOM=5 SECONDS=20 npm run perf
 *
 * Scenario: half of the rooms play the real-time Plaza (players keep walking),
 * the other half sit in a Lounge and chat. Measures connection time,
 * round-trip latency under load (ping/pong), message throughput, memory, CPU,
 * and a reconnection storm (25 % of clients drop and come back).
 */
import { performance } from "node:perf_hooks";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { startEngine, client, sleep } from "../helpers.js";
import plaza from "../../demos/games/plaza.js";
import lounge from "../../demos/games/lounge.js";

const ROOMS = Number(process.env.ROOMS) || 100;
const PER_ROOM = Number(process.env.PER_ROOM) || 4;
const SECONDS = Number(process.env.SECONDS) || 15;
const pct = (arr, p) => { const s = arr.slice().sort((a, b) => a - b); return +s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))].toFixed(2); };

const engine = await startEngine([plaza, lounge], { maxRooms: ROOMS + 10 });
const cpu0 = process.cpuUsage();
const t0 = performance.now();
const clients = [];
const connectTimes = [];

for (let r = 0; r < ROOMS; r++) {
  const game = r % 2 ? "lounge" : "plaza";
  const t = performance.now();
  const host = await (await client(engine)).hello();
  host.send({ type: "create", game, name: "H" + r, visibility: "public" });
  const { code } = (await host.waitView()).view;
  connectTimes.push(performance.now() - t);
  host.game = game; clients.push(host);
  await Promise.all(Array.from({ length: PER_ROOM - 1 }, async (_, i) => {
    const t1 = performance.now();
    const c = await (await client(engine)).hello();
    c.send({ type: "join", code, name: `P${r}-${i}` });
    await c.waitView((v) => v.code === code);
    connectTimes.push(performance.now() - t1);
    c.game = game; clients.push(c);
  }));
}
const setupMs = performance.now() - t0;
console.log(`${clients.length} clients in ${ROOMS} rooms connected in ${(setupMs / 1000).toFixed(1)} s`);

// activity
let stop = false;
const activity = clients.map(async (c) => {
  while (!stop) {
    if (c.game === "plaza") c.send({ type: "action", name: "moveTo", data: { x: Math.random() * 20 - 10, z: Math.random() * 20 - 10 } });
    else if (Math.random() < 0.15) c.send({ type: "chat", text: "hello " + Math.random().toString(36).slice(2, 6) });
    else c.send({ type: "action", name: "emote", data: { index: Math.floor(Math.random() * 6) } });
    await sleep(500 + Math.random() * 1000);
  }
});
// latency probes: ping/pong round trip from a sample of clients
const rtts = [];
const sample = clients.filter((_, i) => i % 5 === 0);
const msgs0 = engine.counters.messagesOut;
const probeEnd = Date.now() + SECONDS * 1000;
let peakRss = 0;
while (Date.now() < probeEnd) {
  await Promise.all(sample.map(async (c) => {
    const t = performance.now();
    const w = c.wait((m) => m.type === "pong" && m.t === t, 5000);
    c.send({ type: "ping", t });
    try { await w; rtts.push(performance.now() - t); } catch { rtts.push(5000); }
  }));
  peakRss = Math.max(peakRss, process.memoryUsage().rss);
  await sleep(250);
}
const msgsPerSec = (engine.counters.messagesOut - msgs0) / SECONDS;
stop = true;
await Promise.all(activity);

// reconnection storm
const dropped = clients.filter((_, i) => i % 4 === 1);
const tokens = dropped.map((c) => ({ token: c.token, code: c.view.code }));
await Promise.all(dropped.map((c) => c.drop()));
const tr = performance.now();
let refused = 0;
const back = await Promise.all(tokens.map(async ({ token, code }) => {
  // the operating system may refuse some of the simultaneous connections: retry like the browser client does
  for (let attempt = 0; ; attempt++) {
    try {
      const c = await client(engine, { token });
      await c.hello();
      await c.waitView((v) => v.code === code, 10000);
      return c;
    } catch (e) { if (attempt > 10) throw e; refused++; await sleep(100 * (attempt + 1)); }
  }
}));
const reconnectMs = performance.now() - tr;

const cpu = process.cpuUsage(cpu0);
const wall = (performance.now() - t0) / 1000;
const result = {
  date: new Date().toISOString(), node: process.version, platform: `${process.platform} ${process.arch}`,
  rooms: ROOMS, clients: clients.length, seconds: SECONDS,
  setupSeconds: +(setupMs / 1000).toFixed(2),
  connectMs: { p50: pct(connectTimes, 50), p95: pct(connectTimes, 95), max: pct(connectTimes, 100) },
  rttMs: { samples: rtts.length, p50: pct(rtts, 50), p95: pct(rtts, 95), p99: pct(rtts, 99), max: pct(rtts, 100) },
  serverMessagesPerSecond: Math.round(msgsPerSec),
  rateLimited: engine.counters.rateLimited,
  reconnection: { clients: back.length, allBackSeconds: +(reconnectMs / 1000).toFixed(2), refusedThenRetried: refused },
  memoryPeakMB: Math.round(peakRss / 1048576),
  cpuPercentOfOneCore: Math.round(((cpu.user + cpu.system) / 1e6 / wall) * 100),
  note: "Clients and server run in the same Node.js process, so CPU and memory include the test clients.",
};
console.log(JSON.stringify(result, null, 2));
const out = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "test-results");
mkdirSync(out, { recursive: true });
writeFileSync(join(out, `perf-${ROOMS}x${PER_ROOM}.json`), JSON.stringify(result, null, 2));
for (const c of [...clients, ...back]) c.ws.terminate();
await engine.close();
process.exit(0);
