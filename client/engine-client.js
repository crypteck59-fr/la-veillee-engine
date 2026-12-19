/**
 * La Veillée Engine — browser client SDK (no build step, plain ES module).
 *
 *   import { EngineClient } from "/engine/engine-client.js";
 *   const client = new EngineClient({ game: "quiz" });
 *   client.on("view", (view) => render(view));
 *   client.connect();
 *   client.create({ name: "Alice", visibility: "public" });
 *
 * Handles: identity token storage, automatic reconnection with backoff,
 * resuming the current room, server clock offset, typed helpers.
 */
export class EngineClient {
  /**
   * @param {object} opts
   * @param {string} [opts.game]     default game id for create() and listRooms()
   * @param {string} [opts.url]      WebSocket URL (default: same host, /ws)
   * @param {string} [opts.storageKey]  where the identity token is kept
   * @param {Storage} [opts.storage] default: localStorage (sessionStorage for one identity per tab)
   */
  constructor(opts = {}) {
    this.game = opts.game || null;
    this.url = opts.url || `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/ws`;
    this.storageKey = opts.storageKey || "lve-token";
    this.storage = opts.storage || safeStorage();
    this.handlers = new Map();
    this.ws = null;
    this.retry = 0;
    this.status = "idle"; // idle | connecting | open | closed | replaced
    this.playerId = null;
    this.view = null;
    this.clockOffset = 0;
    this.voiceConfig = null;
    this.games = [];
    this.queue = [];
    this.stopped = false;
  }

  /** Subscribe to an event: view, home, rooms, chat, chat-history, error, event, status, welcome, left, voice-state, voice-livekit, rtc. */
  on(type, fn) {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set());
    this.handlers.get(type).add(fn);
    return () => this.handlers.get(type).delete(fn);
  }
  emit(type, data) { for (const fn of this.handlers.get(type) || []) { try { fn(data); } catch (e) { console.error(e); } } }

  connect() {
    this.stopped = false;
    this._setStatus("connecting");
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      ws.send(JSON.stringify({ type: "hello", token: this.storage.get(this.storageKey) || undefined }));
    };
    ws.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      this._receive(m);
    };
    ws.onclose = (e) => {
      if (this.ws !== ws) return;
      if (e.code === 4000 || this.status === "replaced") { this._setStatus("replaced"); return; }
      this._setStatus("closed");
      if (this.stopped) return;
      const delay = Math.min(10_000, 500 * 2 ** this.retry++) * (0.75 + Math.random() * 0.5);
      setTimeout(() => { if (!this.stopped) this.connect(); }, delay);
    };
    return this;
  }

  disconnect() { this.stopped = true; if (this.ws) this.ws.close(); }

  _receive(m) {
    switch (m.type) {
      case "welcome":
        this.playerId = m.playerId;
        if (m.token) this.storage.set(this.storageKey, m.token);
        this.voiceConfig = m.voice;
        this.games = m.games;
        this.clockOffset = m.now - Date.now();
        this._setStatus("open");
        for (const q of this.queue.splice(0)) this.send(q);
        break;
      case "view":
        this.view = m.view;
        this.clockOffset = m.view.now - Date.now();
        break;
      case "home": case "left":
        this.view = null;
        break;
      case "replaced":
        this._setStatus("replaced");
        break;
    }
    this.emit(m.type, m.type === "view" ? m.view : m);
  }

  _setStatus(s) { if (this.status !== s) { this.status = s; this.emit("status", s); } }

  /** Send a raw protocol message (queued until the server said welcome). */
  send(msg) {
    if (this.ws && this.ws.readyState === 1 && (this.status === "open" || msg.type === "hello")) this.ws.send(JSON.stringify(msg));
    else if (this.queue.length < 50) this.queue.push(msg);
  }

  // ---------- helpers ----------
  create({ name, visibility = "private", settings, game } = {}) { this.send({ type: "create", game: game || this.game, name, visibility, settings }); }
  join(code, name) { this.send({ type: "join", code: String(code || "").trim().toUpperCase(), name }); }
  leave() { this.send({ type: "leave" }); }
  /** Ask for the public room list; watch=true keeps it updated (event "rooms"). */
  listRooms({ game, watch = true } = {}) { this.send({ type: "list", game: game ?? this.game, watch }); }
  start() { this.send({ type: "start" }); }
  restart() { this.send({ type: "restart" }); }
  pause() { this.send({ type: "pause" }); }
  settings(values) { this.send({ type: "settings", settings: values }); }
  kick(playerId) { this.send({ type: "kick", playerId }); }
  addBots(count = 1) { this.send({ type: "addBots", count }); }
  removeBots() { this.send({ type: "removeBots" }); }
  act(name, data) { this.send({ type: "action", name, data }); }
  chat(text) { this.send({ type: "chat", text }); }

  /** Seconds left on the phase timer of the current view (server clock). */
  timeLeft(view = this.view) {
    const t = view && view.timer;
    if (!t) return 0;
    if (t.paused) return t.remaining / 1000;
    return Math.max(0, (t.endsAt - (Date.now() + this.clockOffset)) / 1000);
  }
  /** The player object of `id` (default: me) in the current view. */
  player(id = this.playerId) { return (this.view?.players || []).find((p) => p.id === id) || null; }
}

function safeStorage() {
  try {
    const s = window.localStorage; s.setItem("lve-test", "1"); s.removeItem("lve-test");
    return { get: (k) => s.getItem(k), set: (k, v) => s.setItem(k, v) };
  } catch {
    const mem = new Map();
    return { get: (k) => mem.get(k) ?? null, set: (k, v) => mem.set(k, v) };
  }
}

/** sessionStorage adapter: one identity per browser tab (handy for local testing). */
export function tabStorage() {
  try { const s = window.sessionStorage; return { get: (k) => s.getItem(k), set: (k, v) => s.setItem(k, v) }; }
  catch { return safeStorage(); }
}

/** Escape text before putting it in HTML. */
export const escapeHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
