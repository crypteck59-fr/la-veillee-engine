/**
 * Room Manager — public and private rooms, players, seats and hosts.
 *
 * - Every room has a 4-letter code (no I, L, O to avoid confusion).
 * - "public" rooms appear in the room list; "private" rooms are joined by code only.
 * - A player who loses the connection keeps the seat for a while
 *   (lobbyHoldMs in the lobby, seatHoldMs during a game) and gets it back
 *   automatically by reconnecting with the same session token.
 * - When the host leaves or stays offline, another connected human becomes host.
 */
import { randomInt } from "node:crypto";
import { GameError, sanitizeName } from "../sdk/index.js";
import { GameSession } from "../state/game-session.js";

const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ";
export const CODE_RE = /^[A-HJKMNP-Z]{4}$/;

export class RoomManager {
  /**
   * @param {object} opts { games: Map<id, game>, log, lobbyHoldMs, seatHoldMs, hostGraceMs, maxRooms, chatHistory }
   */
  constructor(opts) {
    this.games = opts.games;
    this.log = opts.log;
    this.lobbyHoldMs = opts.lobbyHoldMs ?? 30_000;
    this.seatHoldMs = opts.seatHoldMs ?? 120_000;
    this.hostGraceMs = opts.hostGraceMs ?? 15_000;
    this.maxRooms = opts.maxRooms ?? 500;
    this.chatHistory = opts.chatHistory ?? 50;
    this.rooms = new Map();
    this.playerRoom = new Map(); // playerId -> room code (to resume after a reconnection)
    this.watchers = new Map();   // conn -> gameId|null : clients looking at the room list
    this.listTimer = null;
    this.onRoomClosed = null;    // hook for the bot manager / voice
  }

  newCode() {
    for (let tries = 0; tries < 1000; tries++) {
      const c = Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
      if (!this.rooms.has(c)) return c;
    }
    throw new GameError("Server is full, try again later.");
  }

  roomOf(playerId) { const c = this.playerRoom.get(playerId); return c ? this.rooms.get(c) || null : null; }

  get(code) { return this.rooms.get(String(code || "").toUpperCase().trim()) || null; }

  create({ gameId, visibility = "private", settings }) {
    const game = this.games.get(gameId);
    if (!game) throw new GameError("Unknown game.");
    if (this.rooms.size >= this.maxRooms) throw new GameError("Server is full, try again later.");
    const room = {
      code: this.newCode(),
      gameId,
      visibility: visibility === "public" ? "public" : "private",
      hostId: null,
      createdAt: Date.now(),
      lastActivity: Date.now(),
      players: new Map(),
      voice: new Set(),
      chat: [],
      session: null,
    };
    room.session = new GameSession(game, room, {
      broadcast: () => this.broadcast(room),
      sendTo: (id, msg) => this.sendTo(room, id, msg),
      sendAll: (msg) => this.sendAll(room, msg),
      log: this.log,
    });
    if (settings) room.session.updateSettings(settings);
    this.rooms.set(room.code, room);
    this.log.info(`room ${room.code} created (${gameId}, ${room.visibility})`);
    this.listChanged();
    return room;
  }

  /** Add a new player or re-attach an existing one. Returns the player. */
  join(room, { playerId, name, conn, isBot = false }) {
    let p = room.players.get(playerId);
    if (p) { this.attach(room, p, conn); return p; }
    const game = room.session.game;
    if (room.session.status !== "lobby" && !game.allowLateJoin) throw new GameError("This game is in progress. Wait for the next one.");
    if (room.players.size >= game.maxPlayers) throw new GameError("This room is full.");
    let nm = sanitizeName(name) || `Player ${room.players.size + 1}`;
    const base = nm; let i = 2;
    while ([...room.players.values()].some((x) => x.name.toLowerCase() === nm.toLowerCase())) nm = `${base} ${i++}`.slice(0, 24);
    p = { id: playerId, name: nm, isBot, connected: false, conn: null, score: 0, joinedAt: Date.now(), holdTimer: null, hostTimer: null };
    room.players.set(playerId, p);
    this.playerRoom.set(playerId, room.code);
    if (!room.hostId && !isBot) room.hostId = playerId;
    room.session.playerJoined(p);
    if (game.autoStart && room.session.status === "lobby" && room.players.size >= game.minPlayers) room.session.start();
    this.attach(room, p, conn, true);
    this.listChanged();
    return p;
  }

  /** Bind a connection to a player (new device or reconnection). */
  attach(room, p, conn, fresh = false) {
    if (p.conn && p.conn !== conn) {
      // Same player opened the game elsewhere: the newest connection wins.
      p.conn.room = null;
      p.conn.send({ type: "replaced" });
      p.conn.close(4000, "replaced");
    }
    const wasOffline = !p.connected && !fresh;
    p.conn = conn;
    p.connected = true;
    clearTimeout(p.holdTimer); p.holdTimer = null;
    clearTimeout(p.hostTimer); p.hostTimer = null;
    conn.room = room;
    conn.playerId = p.id;
    this.unwatch(conn);
    room.lastActivity = Date.now();
    if (!room.hostId && !p.isBot) room.hostId = p.id;
    if (wasOffline) room.session.playerReconnected(p);
    conn.send({ type: "chat-history", messages: room.chat });
    this.broadcast(room);
    this.voiceState(room);
  }

  /** The connection dropped: keep the seat for a while. */
  disconnected(room, conn) {
    const p = room.players.get(conn.playerId);
    if (!p || p.conn !== conn) return;
    p.conn = null;
    p.connected = false;
    if (room.voice.delete(p.id)) this.voiceState(room);
    const hold = room.session.status === "playing" ? this.seatHoldMs : this.lobbyHoldMs;
    p.holdTimer = setTimeout(() => { if (!p.connected && room.players.get(p.id) === p) this.remove(room, p.id, "timeout"); }, hold);
    if (p.holdTimer.unref) p.holdTimer.unref();
    if (room.hostId === p.id) {
      p.hostTimer = setTimeout(() => { if (!p.connected && room.hostId === p.id) { this.pickHost(room, p.id); this.broadcast(room); } }, this.hostGraceMs);
      if (p.hostTimer.unref) p.hostTimer.unref();
    }
    this.broadcast(room);
    this.listChanged();
  }

  /** Remove a player for good (left, kicked or seat timeout). */
  remove(room, playerId, reason = "left") {
    const p = room.players.get(playerId);
    if (!p) return;
    clearTimeout(p.holdTimer); clearTimeout(p.hostTimer);
    room.players.delete(playerId);
    room.voice.delete(playerId);
    if (this.playerRoom.get(playerId) === room.code) this.playerRoom.delete(playerId);
    if (p.conn) { p.conn.room = null; p.conn.send({ type: "left", reason }); }
    try { room.session.playerLeft(p); } catch (e) { this.log.error("onLeave error", e); }
    if (room.hostId === playerId) this.pickHost(room, playerId);
    const humans = [...room.players.values()].filter((x) => !x.isBot);
    if (!humans.length) return this.close(room, "empty");
    if (room.session.status === "playing" && room.players.size < room.session.game.minPlayers && room.session.game.endWhenTooFew !== false) {
      room.session.ctx.end({ reason: "not_enough_players" });
    }
    this.systemChat(room, `${p.name} ${reason === "kicked" ? "was removed" : "left"}.`);
    room.session.changed();
    this.voiceState(room);
    this.listChanged();
  }

  pickHost(room, exceptId) {
    const all = [...room.players.values()].filter((x) => !x.isBot && x.id !== exceptId);
    const next = all.find((x) => x.connected) || all[0];
    room.hostId = next ? next.id : null;
  }

  close(room, reason = "closed") {
    if (!this.rooms.has(room.code)) return;
    this.rooms.delete(room.code);
    room.session.dispose();
    for (const p of room.players.values()) {
      clearTimeout(p.holdTimer); clearTimeout(p.hostTimer);
      if (this.playerRoom.get(p.id) === room.code) this.playerRoom.delete(p.id);
      if (p.conn) { p.conn.room = null; p.conn.send({ type: "left", reason }); }
    }
    room.players.clear();
    this.log.info(`room ${room.code} closed (${reason})`);
    if (this.onRoomClosed) this.onRoomClosed(room);
    this.listChanged();
  }

  // ---------- messaging ----------
  broadcast(room) {
    room.lastActivity = Date.now();
    for (const p of room.players.values()) {
      if (!p.conn) continue;
      let v;
      try { v = room.session.viewFor(p.id); }
      catch (e) { this.log.error(`[${room.gameId}/${room.code}] view error`, e); continue; }
      p.conn.send({ type: "view", view: v });
    }
  }
  sendTo(room, playerId, msg) { const p = room.players.get(playerId); if (p && p.conn) p.conn.send(msg); }
  sendAll(room, msg) { for (const p of room.players.values()) if (p.conn) p.conn.send(msg); }

  chat(room, p, text) {
    const msg = { from: p.id, name: p.name, text, at: Date.now() };
    room.chat.push(msg);
    if (room.chat.length > this.chatHistory) room.chat.shift();
    this.sendAll(room, { type: "chat", message: msg });
  }
  systemChat(room, text) {
    const msg = { from: null, name: "", text, at: Date.now(), system: true };
    room.chat.push(msg);
    if (room.chat.length > this.chatHistory) room.chat.shift();
    this.sendAll(room, { type: "chat", message: msg });
  }

  voiceState(room) {
    this.sendAll(room, { type: "voice-state", members: [...room.voice] });
  }

  // ---------- room list ----------
  listPublic(gameId = null) {
    const out = [];
    for (const r of this.rooms.values()) {
      if (r.visibility !== "public") continue;
      if (gameId && r.gameId !== gameId) continue;
      const g = r.session.game, host = r.players.get(r.hostId);
      out.push({
        code: r.code, game: r.gameId, gameName: g.name, status: r.session.status,
        players: r.players.size, maxPlayers: g.maxPlayers, host: host ? host.name : "",
        joinable: (r.session.status === "lobby" || g.allowLateJoin) && r.players.size < g.maxPlayers,
      });
    }
    return out.sort((a, b) => Number(b.joinable) - Number(a.joinable) || b.players - a.players);
  }
  watch(conn, gameId) { this.watchers.set(conn, gameId || null); conn.send({ type: "rooms", rooms: this.listPublic(gameId) }); }
  unwatch(conn) { this.watchers.delete(conn); }
  /** Debounced push of the room list to clients on the home screen. */
  listChanged() {
    if (this.listTimer || !this.watchers.size) return;
    this.listTimer = setTimeout(() => {
      this.listTimer = null;
      for (const [conn, gameId] of this.watchers) conn.send({ type: "rooms", rooms: this.listPublic(gameId) });
    }, 250);
    if (this.listTimer.unref) this.listTimer.unref();
  }

  /** Remove rooms without connected humans for too long. */
  sweep(maxIdleMs = 30 * 60_000) {
    const now = Date.now();
    for (const r of [...this.rooms.values()]) {
      const online = [...r.players.values()].some((p) => p.connected && !p.isBot);
      if (!online && now - r.lastActivity > maxIdleMs) this.close(r, "idle");
    }
  }

  dispose() {
    clearTimeout(this.listTimer);
    for (const r of [...this.rooms.values()]) this.close(r, "shutdown");
  }

  stats() {
    let players = 0, online = 0, bots = 0, playing = 0;
    for (const r of this.rooms.values()) {
      if (r.session.status === "playing") playing++;
      for (const p of r.players.values()) { players++; if (p.connected) online++; if (p.isBot) bots++; }
    }
    return { rooms: this.rooms.size, playing, players, online, bots, watchers: this.watchers.size };
  }
}
