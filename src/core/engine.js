/**
 * Engine Core — wires every module together behind one HTTP + WebSocket server.
 *
 *   const engine = createEngine({ games: [myGame] });
 *   await engine.listen(3000);
 */
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { json } from "./http-util.js";
import { WebSocketServer } from "ws";
import { createLogger } from "./logger.js";
import { serveFile } from "./static.js";
import { createSessions } from "../multiplayer/session.js";
import { createProtocol, initConnection } from "../multiplayer/protocol.js";
import { RoomManager } from "../rooms/room-manager.js";
import { BotManager } from "../bots/bot-manager.js";
import { createVoice } from "../voice/voice.js";
import { createDevTools } from "../devtools/devtools.js";
import { defineGame } from "../sdk/index.js";

export const VERSION = "0.1.0";
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const optionalDir = (pkg) => { try { return dirname(require.resolve(pkg)); } catch { return null; } };

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "SAMEORIGIN",
  "Permissions-Policy": "camera=(), geolocation=(), microphone=(self)",
};

export function createEngine(options = {}) {
  const log = options.logger || createLogger(options.logLevel || "info");
  const games = new Map();
  for (const g of options.games || []) {
    const game = Object.isFrozen(g) && g.view ? g : defineGame(g);
    if (games.has(game.id)) throw new Error(`Duplicate game id: ${game.id}`);
    games.set(game.id, game);
  }
  const counters = { messagesIn: 0, messagesOut: 0, bytesOut: 0, rateLimited: 0, connectionsTotal: 0, connectionsOpen: 0, startedAt: Date.now() };
  const sessions = createSessions(options.secret);
  if (!options.secret) log.warn("ENGINE_SECRET is not set: a random one is used (players lose their seat after a restart).");
  const rooms = new RoomManager({ games, log, lobbyHoldMs: options.lobbyHoldMs, seatHoldMs: options.seatHoldMs, hostGraceMs: options.hostGraceMs, maxRooms: options.maxRooms });
  const voice = createVoice(options.voice || {});
  let protocol;
  const bots = new BotManager({ rooms, getProtocol: () => protocol, log });
  rooms.onRoomClosed = (room) => bots.roomClosed(room);
  const engine = { games, rooms, bots, sessions, voice, log, counters, version: VERSION };
  protocol = createProtocol(engine);
  engine.protocol = protocol;

  // ---------- HTTP ----------
  const mounts = [];
  const routes = [];
  const mount = (prefix, dir, opts) => { if (dir) mounts.push({ prefix: prefix.endsWith("/") ? prefix : prefix + "/", dir, opts }); };
  mount("/engine/", join(here, "..", "..", "client"));
  mount("/vendor/three/", optionalDir("three"));
  mount("/vendor/livekit-client/", optionalDir("livekit-client"));
  for (const s of options.static || []) mount(s.prefix, s.dir, s);
  const route = (method, path, handler) => routes.push({ method, path, handler });

  const devtools = createDevTools(engine, options.devToolsToken || "");

  const server = createServer((req, res) => {
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
    const url = new URL(req.url, "http://localhost");
    const path = url.pathname;
    try {
      if (path === "/healthz") return json(res, 200, { ok: true, version: VERSION, uptime: Math.round(process.uptime()) });
      if (path === "/_dev" || path.startsWith("/_dev/")) return devtools.handle(req, res, url);
      for (const r of routes) if ((r.method === req.method || r.method === "*") && r.path === path) return r.handler(req, res, url);
      if (req.method === "GET" || req.method === "HEAD") {
        // longest prefix first
        for (const m of [...mounts].sort((a, b) => b.prefix.length - a.prefix.length)) {
          if (path === m.prefix.slice(0, -1)) { res.writeHead(301, { Location: m.prefix }); return res.end(); }
          if (path.startsWith(m.prefix) && serveFile(req, res, m.dir, path.slice(m.prefix.length - 1), m.opts)) return;
        }
      }
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
    } catch (e) {
      log.error("http error", e);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  });

  // ---------- WebSocket ----------
  const wsPath = options.wsPath || "/ws";
  const maxPayload = (options.maxPayloadKB || 16) * 1024;
  const wss = new WebSocketServer({ noServer: true, maxPayload });
  const allowed = options.allowedOrigins ? new Set(options.allowedOrigins) : null;

  function originOk(req) {
    const origin = req.headers.origin;
    if (!origin) return true; // non-browser clients (tests, bots, native apps)
    if (allowed) return allowed.has(origin);
    try { return new URL(origin).host === req.headers.host; } catch { return false; }
  }

  server.on("upgrade", (req, socket, head) => {
    const path = new URL(req.url, "http://localhost").pathname;
    if (path !== wsPath || !originOk(req)) { socket.write("HTTP/1.1 403 Forbidden\r\n\r\n"); return socket.destroy(); }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
  });

  wss.on("connection", (ws) => {
    counters.connectionsTotal++; counters.connectionsOpen++;
    ws.isAlive = true;
    const conn = initConnection({
      send(msg) {
        if (ws.readyState !== 1) return;
        if (ws.bufferedAmount > 4 * 1024 * 1024) { ws.terminate(); return; } // too slow to keep up
        const data = JSON.stringify(msg);
        counters.messagesOut++; counters.bytesOut += data.length; conn.stats.out++;
        ws.send(data);
      },
      close(code, reason) { try { ws.close(code, reason); } catch { /* already closed */ } },
    }, "ws");
    ws.on("pong", () => { ws.isAlive = true; });
    ws.on("message", (raw, isBinary) => {
      if (isBinary) return;
      let m; try { m = JSON.parse(raw); } catch { return; }
      protocol.handle(conn, m);
    });
    ws.on("close", () => { counters.connectionsOpen--; protocol.closed(conn); });
    ws.on("error", () => {});
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) { ws.terminate(); continue; }
      ws.isAlive = false;
      try { ws.ping(); } catch { /* ignore */ }
    }
  }, options.heartbeatMs || 30_000);
  heartbeat.unref();
  const sweeper = setInterval(() => rooms.sweep(), 5 * 60_000);
  sweeper.unref();

  Object.assign(engine, {
    server, mount, route,
    stats() {
      const mem = process.memoryUsage();
      return {
        version: VERSION, uptime: Math.round((Date.now() - counters.startedAt) / 1000),
        ...rooms.stats(), botsRunning: bots.count(), voiceMode: voice.mode,
        connections: counters.connectionsOpen, connectionsTotal: counters.connectionsTotal,
        messagesIn: counters.messagesIn, messagesOut: counters.messagesOut, bytesOut: counters.bytesOut, rateLimited: counters.rateLimited,
        memoryMB: Math.round(mem.rss / 1048576), heapMB: Math.round(mem.heapUsed / 1048576),
        games: [...games.values()].map((g) => g.id),
      };
    },
    listen(port = options.port ?? 3000, host = options.host ?? "127.0.0.1") {
      return new Promise((resolveP, reject) => {
        server.once("error", reject);
        server.listen(port, host, () => {
          const a = server.address();
          engine.port = a.port;
          engine.url = `http://${host === "0.0.0.0" ? "localhost" : host}:${a.port}`;
          log.info(`La Veillée Engine ${VERSION} listening on ${engine.url} (voice: ${voice.mode})`);
          resolveP({ port: a.port, url: engine.url });
        });
      });
    },
    close() {
      clearInterval(heartbeat); clearInterval(sweeper);
      rooms.dispose();
      for (const ws of wss.clients) ws.terminate();
      return new Promise((r) => { wss.close(() => server.close(() => r())); server.closeAllConnections?.(); });
    },
  });
  return engine;
}

export { json, safeEqual } from "./http-util.js";
