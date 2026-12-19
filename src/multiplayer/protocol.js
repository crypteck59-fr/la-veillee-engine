/**
 * Multiplayer protocol — one JSON message in, zero or more JSON messages out.
 *
 * Works with any "connection" object that has send(msg), close(code, reason)
 * and the mutable fields playerId / room. Real browsers (WebSocket) and bots
 * (in-process) go through exactly the same code path.
 */
import { GameError, sanitizeText } from "../sdk/index.js";
import { TokenBucket } from "./rate-limit.js";

let nextConnId = 1;

export function initConnection(conn, kind) {
  conn.id = nextConnId++;
  conn.kind = kind;
  conn.playerId = null;
  conn.room = null;
  conn.bucket = new TokenBucket(60, 30);     // 30 msg/s sustained, bursts of 60
  conn.chatBucket = new TokenBucket(5, 0.5); // 1 chat message every 2 s, bursts of 5
  conn.stats = { in: 0, out: 0 };
  return conn;
}

/**
 * @param {object} engine { rooms, sessions, games, voice, bots, log, counters }
 */
export function createProtocol(engine) {
  const { rooms, sessions, voice, log } = engine;
  const fail = (msg, code) => { throw new GameError(msg, code); };

  const requireRoom = (conn) => conn.room || fail("You are not in a room.", "no_room");
  const requireHost = (conn) => {
    const room = requireRoom(conn);
    if (room.hostId !== conn.playerId) fail("Only the host can do that.", "not_host");
    return room;
  };
  const leaveCurrent = (conn) => {
    if (conn.room) rooms.remove(conn.room, conn.playerId, "left");
    conn.room = null;
  };

  const handlers = {
    hello(conn, m) {
      let id = conn.kind === "bot" ? conn.botId : sessions.verify(m.token);
      let token = m.token;
      if (!id) ({ playerId: id, token } = sessions.issue());
      conn.playerId = id;
      conn.send({
        type: "welcome", playerId: id, token: conn.kind === "bot" ? undefined : token,
        games: [...engine.games.values()].map((g) => ({ id: g.id, name: g.name, minPlayers: g.minPlayers, maxPlayers: g.maxPlayers })),
        voice: voice.clientConfig(), now: Date.now(),
      });
      const room = rooms.roomOf(id);
      if (room && room.players.has(id)) rooms.attach(room, room.players.get(id), conn);
      else conn.send({ type: "home" });
    },
    list(conn, m) {
      const gameId = typeof m.game === "string" ? m.game : null;
      if (m.watch === false) return rooms.unwatch(conn);
      if (m.watch) return rooms.watch(conn, gameId);
      conn.send({ type: "rooms", rooms: rooms.listPublic(gameId) });
    },
    create(conn, m) {
      if (conn.kind === "bot") fail("Bots cannot create rooms.");
      leaveCurrent(conn);
      const room = rooms.create({ gameId: String(m.game || ""), visibility: m.visibility, settings: m.settings });
      try { rooms.join(room, { playerId: conn.playerId, name: m.name, conn }); }
      catch (e) { rooms.close(room, "error"); throw e; }
    },
    join(conn, m) {
      const room = rooms.get(m.code) || fail("No room with this code.", "not_found");
      if (conn.room && conn.room !== room) leaveCurrent(conn);
      rooms.join(room, { playerId: conn.playerId, name: m.name, conn, isBot: conn.kind === "bot" });
    },
    leave(conn) {
      leaveCurrent(conn);
      conn.send({ type: "home" });
    },
    settings(conn, m) { requireHost(conn).session.updateSettings(m.settings); },
    start(conn) { requireHost(conn).session.start(); },
    restart(conn) { requireHost(conn).session.restart(); },
    pause(conn) { requireHost(conn).session.togglePause(conn.playerId); },
    kick(conn, m) {
      const room = requireHost(conn);
      if (m.playerId === conn.playerId) fail("You cannot remove yourself.");
      if (!room.players.has(m.playerId)) fail("Unknown player.");
      rooms.remove(room, m.playerId, "kicked");
    },
    addBots(conn, m) {
      const room = requireHost(conn);
      const n = Math.max(1, Math.min(10, Number(m.count) || 1));
      engine.bots.add(room, n);
    },
    removeBots(conn) { engine.bots.removeAll(requireHost(conn)); },
    action(conn, m) {
      const room = requireRoom(conn);
      room.session.act(conn.playerId, String(m.name || ""), m.data);
    },
    chat(conn, m) {
      const room = requireRoom(conn);
      if (!conn.chatBucket.take()) fail("You are sending messages too fast.", "rate_limited");
      const text = sanitizeText(m.text);
      if (!text) return;
      rooms.chat(room, room.players.get(conn.playerId), text);
    },
    voice(conn, m) {
      const room = requireRoom(conn);
      const p = room.players.get(conn.playerId);
      if (m.action === "join") {
        room.voice.add(p.id);
        const lk = voice.joinMessage(room.code, p);
        if (lk) conn.send(lk);
      } else room.voice.delete(p.id);
      rooms.voiceState(room);
    },
    rtc(conn, m) {
      const room = requireRoom(conn);
      if (!room.voice.has(conn.playerId) || !room.voice.has(m.to) || m.to === conn.playerId) return;
      if (!m.data || JSON.stringify(m.data).length > 16_000) return;
      rooms.sendTo(room, m.to, { type: "rtc", from: conn.playerId, data: m.data });
    },
    ping(conn, m) { conn.send({ type: "pong", t: m.t, now: Date.now() }); },
  };

  return {
    /** Handle one already-parsed message. Never throws. */
    handle(conn, m) {
      conn.stats.in++;
      engine.counters.messagesIn++;
      if (!m || typeof m !== "object" || typeof m.type !== "string") return;
      if (!conn.bucket.take()) {
        engine.counters.rateLimited++;
        return conn.send({ type: "error", code: "rate_limited", message: "Slow down!" });
      }
      const h = Object.prototype.hasOwnProperty.call(handlers, m.type) ? handlers[m.type] : null;
      if (!h) return conn.send({ type: "error", code: "unknown_type", message: "Unknown message type." });
      if (m.type !== "hello" && !conn.playerId) return conn.send({ type: "error", code: "no_hello", message: "Say hello first." });
      try { h(conn, m); }
      catch (e) {
        if (e instanceof GameError) conn.send({ type: "error", code: e.code, message: e.publicMessage, re: m.type });
        else { log.error(`handler ${m.type} failed`, e); conn.send({ type: "error", code: "internal", message: "Something went wrong.", re: m.type }); }
      }
    },
    /** The connection is gone. */
    closed(conn) {
      rooms.unwatch(conn);
      if (conn.room) rooms.disconnected(conn.room, conn);
      conn.room = null;
    },
  };
}
