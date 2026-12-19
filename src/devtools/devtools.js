/**
 * Developer Tools — a small dashboard at /_dev to watch rooms and add bots.
 *
 * Disabled unless a token is configured (DEV_TOOLS_TOKEN). Every request must
 * carry the token (query ?token= for the page, header X-Dev-Token for the API).
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { json, readJson, safeEqual } from "../core/http-util.js";

const here = dirname(fileURLToPath(import.meta.url));

export function createDevTools(engine, token) {
  const enabled = typeof token === "string" && token.length >= 8;
  if (token && !enabled) engine.log.warn("DEV_TOOLS_TOKEN is too short (8 characters minimum): developer tools stay disabled.");
  let page = null;

  const roomDetails = (r) => ({
    code: r.code, game: r.gameId, visibility: r.visibility, status: r.session.status, phase: r.session.phase,
    paused: !!r.session.paused, hostId: r.hostId, createdAt: r.createdAt, lastActivity: r.lastActivity,
    timer: r.session.timer.describe(), voice: [...r.voice],
    players: [...r.players.values()].map((p) => ({ id: p.id, name: p.name, isBot: p.isBot, connected: p.connected, score: p.score })),
    state: truncate(r.session.state),
  });

  return {
    enabled,
    async handle(req, res, url) {
      if (!enabled) return json(res, 404, { error: "Developer tools are disabled. Set DEV_TOOLS_TOKEN." });
      const given = req.headers["x-dev-token"] || url.searchParams.get("token") || "";
      if (!safeEqual(given, token)) return json(res, 401, { error: "Invalid token." });
      const path = url.pathname;
      if (path === "/_dev" || path === "/_dev/") {
        page ??= readFileSync(join(here, "dashboard.html"), "utf8");
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
        return res.end(page);
      }
      if (path === "/_dev/api/stats" && req.method === "GET") return json(res, 200, engine.stats());
      if (path === "/_dev/api/rooms" && req.method === "GET") return json(res, 200, [...engine.rooms.rooms.values()].map(roomDetails));
      const m = path.match(/^\/_dev\/api\/rooms\/([A-Z]{4})\/(bots|close)$/);
      if (m) {
        const room = engine.rooms.get(m[1]);
        if (!room) return json(res, 404, { error: "No such room." });
        try {
          if (m[2] === "bots" && req.method === "POST") {
            const body = (await readJson(req)) || {};
            const ids = engine.bots.add(room, Math.max(1, Math.min(10, Number(body.count) || 1)));
            return json(res, 200, { added: ids.length });
          }
          if (m[2] === "bots" && req.method === "DELETE") { engine.bots.removeAll(room); return json(res, 200, { ok: true }); }
          if (m[2] === "close" && req.method === "POST") { engine.rooms.close(room, "closed by developer"); return json(res, 200, { ok: true }); }
        } catch (e) { return json(res, 400, { error: e.publicMessage || "Failed." }); }
      }
      return json(res, 404, { error: "Unknown endpoint." });
    },
  };
}

/** JSON-safe, size-limited copy of a game state for display. */
function truncate(state) {
  try {
    const s = JSON.stringify(state, (k, v) => (v instanceof Map ? Object.fromEntries(v) : v instanceof Set ? [...v] : v));
    if (!s) return null;
    return s.length > 4000 ? s.slice(0, 4000) + "…" : JSON.parse(s);
  } catch { return "(not serializable)"; }
}
