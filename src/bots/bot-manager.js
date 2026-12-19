/**
 * Bot System — computer players that use the same protocol as humans.
 *
 * A game opts in by providing bot(view, api): it receives exactly the view a
 * human would see (no cheating possible) and calls api.act(...) to play.
 * Bots run in-process: no network, no extra port, but every message still goes
 * through the protocol handler, the rate limiter and the game rules.
 */
import { randomBytes } from "node:crypto";
import { GameError, random } from "../sdk/index.js";
import { initConnection } from "../multiplayer/protocol.js";

const NAMES = ["Ada", "Basile", "Capucine", "Dorian", "Elsa", "Félix", "Gaïa", "Hugo", "Iris", "Jules", "Kenza", "Léon", "Maya", "Noé", "Olga", "Paco"];

export class BotManager {
  constructor({ rooms, getProtocol, log }) {
    this.rooms = rooms;
    this.getProtocol = getProtocol;
    this.log = log;
    this.bots = new Map(); // botId -> bot
  }

  add(room, count = 1) {
    const game = room.session.game;
    if (!game.bot) throw new GameError("This game has no bots.");
    if (room.session.status !== "lobby" && !game.allowLateJoin) throw new GameError("Bots can only join in the lobby.");
    const current = [...room.players.values()].filter((p) => p.isBot).length;
    const room_left = game.maxPlayers - room.players.size;
    const n = Math.min(count, game.maxBots - current, room_left);
    if (n <= 0) throw new GameError("No room for more bots.");
    const added = [];
    for (let i = 0; i < n; i++) added.push(this._spawn(room, game));
    return added;
  }

  _spawn(room, game) {
    const taken = new Set([...room.players.values()].map((p) => p.name));
    const name = "🤖 " + (NAMES.find((x) => !taken.has("🤖 " + x)) || "Bot");
    const id = "bot" + randomBytes(10).toString("hex");
    const timers = new Set(), done = new Set();
    const protocol = this.getProtocol();
    const bot = { id, name, roomCode: room.code, timers, memory: {}, alive: true, view: null };
    const conn = initConnection({
      botId: id,
      send: (msg) => {
        if (!bot.alive) return;
        conn.stats.out++;
        // deliver asynchronously, like a network would, to avoid re-entrant calls
        setImmediate(() => this._receive(bot, game, api, msg));
      },
      close: () => this._dispose(bot),
    }, "bot");
    bot.conn = conn;
    const api = {
      id, name, memory: bot.memory, random,
      get view() { return bot.view; },
      act: (actionName, data) => protocol.handle(conn, { type: "action", name: actionName, data }),
      chat: (text) => protocol.handle(conn, { type: "chat", text }),
      later: (ms, fn) => {
        const t = setTimeout(() => { timers.delete(t); if (bot.alive) { try { fn(); } catch (e) { this.log.warn(`bot ${name}: ${e.message}`); } } }, ms);
        if (t.unref) t.unref();
        timers.add(t);
      },
      /** Run fn once per key (e.g. once per question), after ms. */
      once: (key, ms, fn) => { if (done.has(key)) return; done.add(key); api.later(ms, fn); },
      between: (a, b) => a + Math.random() * (b - a),
    };
    this.bots.set(id, bot);
    protocol.handle(conn, { type: "hello" });
    protocol.handle(conn, { type: "join", code: room.code, name });
    return id;
  }

  _receive(bot, game, api, msg) {
    if (!bot.alive) return;
    if (msg.type === "view") {
      bot.view = msg.view;
      try { game.bot(msg.view, api); } catch (e) { this.log.warn(`bot ${bot.name} strategy error: ${e.message}`); }
    } else if (msg.type === "left" || msg.type === "replaced") this._dispose(bot);
  }

  _dispose(bot) {
    if (!bot.alive) return;
    bot.alive = false;
    for (const t of bot.timers) clearTimeout(t);
    bot.timers.clear();
    this.bots.delete(bot.id);
  }

  removeAll(room) {
    for (const p of [...room.players.values()]) {
      if (!p.isBot) continue;
      const bot = this.bots.get(p.id);
      this.rooms.remove(room, p.id, "left");
      if (bot) this._dispose(bot);
    }
  }

  /** Called when a room closes. */
  roomClosed(room) {
    for (const bot of [...this.bots.values()]) if (bot.roomCode === room.code) this._dispose(bot);
  }

  count() { return this.bots.size; }
}
