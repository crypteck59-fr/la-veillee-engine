/**
 * Game State Manager — runs one game inside one room.
 *
 * Lifecycle (status): "lobby" -> "playing" -> "ended" -> (restart) -> "lobby".
 * Inside "playing", the game moves between its own phases with ctx.setPhase().
 *
 * After every action, timer or tick that changed something, each player gets
 * a fresh *view*: the engine part (players, timer, status) plus game.view(ctx, id).
 * The full state never leaves the server, so hidden information stays hidden.
 */
import { GameError, applySettings, defaultSettings, random } from "../sdk/index.js";
import { PhaseTimer } from "./timer.js";

export class GameSession {
  /**
   * @param {object} game   validated definition (defineGame)
   * @param {object} room   room from the RoomManager
   * @param {object} io     { broadcast(), sendTo(playerId, msg), sendAll(msg), log }
   */
  constructor(game, room, io) {
    this.game = game;
    this.room = room;
    this.io = io;
    this.status = "lobby";
    this.phase = "lobby";
    this.results = null;
    this.paused = null;      // { by, since }
    this.settings = defaultSettings(game.settings);
    this.timer = new PhaseTimer((e) => io.log.error(`[${game.id}/${room.code}] timer error`, e));
    this.dirty = false;
    this.tickHandle = null;
    this.lastTick = 0;
    this.ctx = this._makeContext();
    this.state = {};
    this._setup();
  }

  _makeContext() {
    const s = this;
    const ctx = {
      get state() { return s.state; },
      set state(v) { s.state = v; },
      get settings() { return s.settings; },
      get phase() { return s.phase; },
      get status() { return s.status; },
      get room() { return { code: s.room.code, hostId: s.room.hostId, visibility: s.room.visibility }; },
      /** Players currently in the room (bots included), in join order. */
      get players() { return [...s.room.players.values()].map(publicPlayer); },
      player(id) { const p = s.room.players.get(id); return p ? publicPlayer(p) : null; },
      random,
      /** Move to a phase; with { duration (seconds), onEnd } a timer calls onEnd(ctx). */
      setPhase(name, opts = {}) {
        s.phase = String(name);
        s.timer.clear();
        if (opts.duration > 0 && typeof opts.onEnd === "function") {
          s.timer.start(opts.duration * 1000, () => { opts.onEnd(ctx); s.changed(); });
        }
        s.dirty = true;
      },
      /** Start or replace the timer without changing phase. */
      setTimer(seconds, onEnd) { s.timer.start(seconds * 1000, () => { onEnd(ctx); s.changed(); }); s.dirty = true; },
      clearTimer() { s.timer.clear(); s.dirty = true; },
      timeLeft() { const d = s.timer.describe(); return d ? d.remaining / 1000 : 0; },
      addScore(id, n) { const p = s.room.players.get(id); if (p) { p.score += n; s.dirty = true; } },
      setScore(id, n) { const p = s.room.players.get(id); if (p) { p.score = n; s.dirty = true; } },
      /** Private message to one player (a secret role, a hint...). */
      sendTo(id, type, data) { s.io.sendTo(id, { type: "event", event: type, data }); },
      /** Message to everybody (a sound cue, an animation...). */
      sendAll(type, data) { s.io.sendAll({ type: "event", event: type, data }); },
      /** End the game: results are shown to everyone. */
      end(results = null) {
        s.timer.clear();
        s.status = "ended";
        s.phase = "ended";
        s.results = results;
        s._stopTick();
        s.dirty = true;
      },
      /** Ask the engine to broadcast views (for changes made outside actions). */
      markDirty() { s.dirty = true; },
      /** Throw this to refuse an action with a message for the player. */
      reject(message) { throw new GameError(message); },
      log: s.io.log,
    };
    return ctx;
  }

  _setup() {
    this.state = {};
    const r = this.game.setup ? this.game.setup(this.ctx) : undefined;
    if (r !== undefined) this.state = r;
  }

  /** Broadcast now, or at the next tick for real-time games. */
  changed() {
    this.dirty = true;
    if (!this.game.tickRate || this.status !== "playing") this.flush();
  }

  flush() {
    if (!this.dirty) return;
    this.dirty = false;
    this.io.broadcast();
  }

  updateSettings(incoming) {
    if (this.status !== "lobby") throw new GameError("Settings can only be changed in the lobby.");
    this.settings = applySettings(this.game.settings, this.settings, incoming);
    this._setup();
    this.changed();
  }

  start() {
    if (this.status !== "lobby") throw new GameError("The game has already started.");
    const n = this.room.players.size;
    if (n < this.game.minPlayers) throw new GameError(`At least ${this.game.minPlayers} players are needed.`);
    for (const p of this.room.players.values()) p.score = 0;
    this.status = "playing";
    this.phase = "playing";
    this.results = null;
    if (this.game.start) this.game.start(this.ctx);
    if (this.status === "playing") this._startTick();
    this.changed();
  }

  /** Back to the lobby with fresh state (scores reset). */
  restart() {
    this.timer.clear();
    this._stopTick();
    if (this.paused) { this.paused = null; this.timer.resume(); }
    this.status = "lobby";
    this.phase = "lobby";
    this.results = null;
    for (const p of this.room.players.values()) p.score = 0;
    this._setup();
    this.changed();
  }

  act(playerId, name, data) {
    if (this.paused) throw new GameError("The game is paused.");
    const fn = Object.prototype.hasOwnProperty.call(this.game.actions, name) ? this.game.actions[name] : null;
    if (!fn) throw new GameError("Unknown action.");
    const r = fn(this.ctx, playerId, data ?? null);
    if (r && typeof r.then === "function") throw new GameError("Actions must be synchronous.");
    this.changed();
  }

  togglePause(byId) {
    if (this.status !== "playing") throw new GameError("Nothing to pause.");
    if (this.paused) {
      this.paused = null;
      this.timer.resume();
      this._startTick();
      if (this.game.onPause) this.game.onPause(this.ctx, false);
    } else {
      this.paused = { by: byId, since: Date.now() };
      this.timer.pause();
      this._stopTick();
      if (this.game.onPause) this.game.onPause(this.ctx, true);
    }
    this.dirty = true;
    this.flush();
  }

  playerJoined(p) { if (this.game.onJoin) this.game.onJoin(this.ctx, publicPlayer(p)); this.dirty = true; }
  playerLeft(p) { if (this.game.onLeave) this.game.onLeave(this.ctx, publicPlayer(p)); this.dirty = true; }
  playerReconnected(p) { if (this.game.onReconnect) this.game.onReconnect(this.ctx, publicPlayer(p)); this.dirty = true; }

  _startTick() {
    if (!this.game.tickRate || this.tickHandle) return;
    const every = 1000 / this.game.tickRate;
    this.lastTick = Date.now();
    this.tickHandle = setInterval(() => {
      const now = Date.now(), dt = (now - this.lastTick) / 1000;
      this.lastTick = now;
      try { if (this.game.tick) this.game.tick(this.ctx, dt); }
      catch (e) { this.io.log.error(`[${this.game.id}/${this.room.code}] tick error`, e); }
      this.flush();
    }, every);
    if (this.tickHandle.unref) this.tickHandle.unref();
  }
  _stopTick() { clearInterval(this.tickHandle); this.tickHandle = null; }

  dispose() { this.timer.clear(); this._stopTick(); }

  /** The view of one player (engine part + game part). */
  viewFor(playerId) {
    const room = this.room;
    const pausedBy = this.paused ? room.players.get(this.paused.by) : null;
    return {
      code: room.code,
      game: this.game.id,
      gameName: this.game.name,
      visibility: room.visibility,
      status: this.status,
      phase: this.phase,
      you: playerId,
      isHost: room.hostId === playerId,
      hostId: room.hostId,
      minPlayers: this.game.minPlayers,
      maxPlayers: this.game.maxPlayers,
      canAddBots: !!this.game.bot && this.status === "lobby",
      players: [...room.players.values()].map((p) => ({ ...publicPlayer(p), isHost: p.id === room.hostId })),
      settings: this.settings,
      settingsSchema: this.game.settings,
      timer: this.timer.describe(),
      paused: this.paused ? { by: pausedBy ? pausedBy.name : "", since: this.paused.since } : null,
      results: this.results,
      voice: [...room.voice],
      now: Date.now(),
      view: this.game.view(this.ctx, playerId),
    };
  }
}

export function publicPlayer(p) {
  return { id: p.id, name: p.name, isBot: !!p.isBot, connected: p.connected, score: p.score };
}
