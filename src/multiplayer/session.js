/**
 * Session tokens: a player keeps the same identity across reconnections.
 *
 * Token format: "<playerId>.<signature>" where signature = HMAC-SHA256(secret, playerId).
 * The server stores nothing: it only checks the signature. Without the secret,
 * nobody can forge a token and take another player's seat.
 */
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const ID_RE = /^[a-z0-9]{12,32}$/;

export function createSessions(secret) {
  const key = secret && secret.length >= 16 ? secret : randomBytes(32).toString("hex");
  const sign = (id) => createHmac("sha256", key).update("player:" + id).digest("base64url");
  return {
    /** A brand-new identity. */
    issue(prefix = "") {
      const id = (prefix + randomBytes(12).toString("hex")).slice(0, 32);
      return { playerId: id, token: id + "." + sign(id) };
    },
    /** Returns the playerId if the token is genuine, otherwise null. */
    verify(token) {
      if (typeof token !== "string" || token.length > 120) return null;
      const dot = token.indexOf(".");
      if (dot < 0) return null;
      const id = token.slice(0, dot), sig = token.slice(dot + 1);
      if (!ID_RE.test(id)) return null;
      const expected = Buffer.from(sign(id));
      const given = Buffer.from(sig);
      if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
      return id;
    },
  };
}
