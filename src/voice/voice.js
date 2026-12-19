/**
 * Voice System (server side).
 *
 * Two modes, chosen by configuration:
 * - "p2p" (default): browsers talk directly (WebRTC mesh). The server only
 *   relays the connection setup messages between members of the same room.
 *   Good for small groups (about 6 people).
 * - "livekit": if LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET are set,
 *   the server hands out LiveKit access tokens and the LiveKit server mixes audio.
 */
import { createHmac } from "node:crypto";

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");

/** LiveKit access token (JWT HS256) for one participant in one room. */
export function livekitToken({ apiKey, apiSecret, room, identity, name, ttlSeconds = 6 * 3600, now = Math.floor(Date.now() / 1000) }) {
  const header = b64({ alg: "HS256", typ: "JWT" });
  const payload = b64({
    iss: apiKey, sub: identity, name: name || identity, nbf: now - 10, exp: now + ttlSeconds, jti: `${identity}-${now}`,
    video: { room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: false },
  });
  const sig = createHmac("sha256", apiSecret).update(header + "." + payload).digest("base64url");
  return `${header}.${payload}.${sig}`;
}

export function createVoice(config = {}) {
  const lk = config.livekit || {};
  const livekit = !!(lk.url && lk.apiKey && lk.apiSecret);
  const iceServers = [];
  const stun = (config.stunUrls || ["stun:stun.l.google.com:19302"]).filter(Boolean);
  if (stun.length) iceServers.push({ urls: stun });
  if (config.turnUrls && config.turnUrls.length) iceServers.push({ urls: config.turnUrls, username: config.turnUsername || "", credential: config.turnCredential || "" });
  const prefix = (config.roomPrefix || "lve-").replace(/[^A-Za-z0-9_-]/g, "");
  return {
    mode: livekit ? "livekit" : "p2p",
    /** Sent to every client in the welcome message. */
    clientConfig() { return { mode: livekit ? "livekit" : "p2p", iceServers: livekit ? [] : iceServers }; },
    /** Message for a player joining the voice chat of a room (LiveKit only). */
    joinMessage(roomCode, player) {
      if (!livekit) return null;
      const room = prefix + roomCode;
      return { type: "voice-livekit", url: lk.url, room, token: livekitToken({ apiKey: lk.apiKey, apiSecret: lk.apiSecret, room, identity: player.id, name: player.name }) };
    },
  };
}
