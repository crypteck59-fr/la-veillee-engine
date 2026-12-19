/** Test helpers: start an engine on a random port and drive it with real WebSocket clients. */
import WebSocket from "ws";
import { createEngine, createLogger } from "../src/index.js";

export async function startEngine(games, opts = {}) {
  const engine = createEngine({ games, logger: createLogger("silent"), secret: "test-secret-0123456789abcdef", ...opts });
  await engine.listen(0, "127.0.0.1");
  return engine;
}

/** A scripted client that records every message and can wait for one. */
export async function client(engine, { token, origin } = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${engine.port}/ws`, origin ? { headers: { Origin: origin } } : undefined);
  const c = { ws, messages: [], waiters: [], view: null, token: null, playerId: null, errors: [] };
  ws.on("message", (raw) => {
    const m = JSON.parse(raw);
    c.messages.push(m);
    if (m.type === "view") c.view = m.view;
    if (m.type === "welcome") { c.token = m.token; c.playerId = m.playerId; }
    if (m.type === "error") c.errors.push(m);
    for (const w of [...c.waiters]) if (w.pred(m)) { c.waiters.splice(c.waiters.indexOf(w), 1); clearTimeout(w.t); w.resolve(m); }
  });
  await new Promise((res, rej) => { ws.once("open", res); ws.once("error", rej); });
  c.send = (o) => ws.send(JSON.stringify(o));
  c.wait = (pred, ms = 3000) => new Promise((resolve, reject) => {
    const p = typeof pred === "string" ? (m) => m.type === pred : pred;
    const t = setTimeout(() => reject(new Error("timeout waiting for message; last: " + JSON.stringify(c.messages.slice(-3)))), ms);
    c.waiters.push({ pred: p, resolve, t });
  });
  // resolves at once if the latest view already matches (it may have arrived before we started waiting)
  c.waitView = (pred = () => true, ms) => (c.view && pred(c.view) ? Promise.resolve({ type: "view", view: c.view }) : c.wait((m) => m.type === "view" && pred(m.view), ms));
  c.hello = async () => { const w = c.wait("welcome"); c.send({ type: "hello", token }); await w; return c; };
  c.close = () => new Promise((r) => { if (ws.readyState === 3) return r(); ws.once("close", r); ws.close(); });
  c.drop = () => new Promise((r) => { ws.once("close", r); ws.terminate(); });
  return c;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
