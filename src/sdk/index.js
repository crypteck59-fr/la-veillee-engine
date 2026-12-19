/**
 * Game SDK — everything a game author needs on the server side.
 *
 * A game is a plain object validated by defineGame(). The engine owns rooms,
 * players, connections, timers and broadcasting; the game owns its rules and
 * decides what each player is allowed to see (view()).
 */
import { randomInt } from "node:crypto";

/** Error whose message is safe to show to the player who triggered it. */
export class GameError extends Error {
  constructor(message, code = "game_error") {
    super(message);
    this.name = "GameError";
    this.publicMessage = message;
    this.code = code;
  }
}

const ID_RE = /^[a-z][a-z0-9-]{0,39}$/;
const SETTING_TYPES = new Set(["number", "boolean", "select"]);

/**
 * Validate a game definition and fill in defaults. Throws a TypeError that
 * explains what is wrong, so authors find mistakes at startup, not mid-game.
 */
export function defineGame(def) {
  if (!def || typeof def !== "object") throw new TypeError("defineGame() expects an object");
  if (!ID_RE.test(def.id || "")) throw new TypeError(`game.id must match ${ID_RE} (got ${JSON.stringify(def.id)})`);
  const name = String(def.name || def.id);
  const minPlayers = def.minPlayers ?? 1;
  const maxPlayers = def.maxPlayers ?? 8;
  if (!Number.isInteger(minPlayers) || minPlayers < 1) throw new TypeError(`${def.id}: minPlayers must be an integer >= 1`);
  if (!Number.isInteger(maxPlayers) || maxPlayers < minPlayers || maxPlayers > 100) throw new TypeError(`${def.id}: maxPlayers must be an integer between minPlayers and 100`);
  if (def.view !== undefined && typeof def.view !== "function") throw new TypeError(`${def.id}: view must be a function (ctx, playerId) => object`);
  for (const hook of ["setup", "start", "onJoin", "onLeave", "onReconnect", "tick", "onPause"]) {
    if (def[hook] !== undefined && typeof def[hook] !== "function") throw new TypeError(`${def.id}: ${hook} must be a function`);
  }
  const actions = def.actions ?? {};
  if (typeof actions !== "object") throw new TypeError(`${def.id}: actions must be an object of functions`);
  for (const [k, fn] of Object.entries(actions)) {
    if (!/^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/.test(k)) throw new TypeError(`${def.id}: invalid action name ${JSON.stringify(k)}`);
    if (typeof fn !== "function") throw new TypeError(`${def.id}: action ${k} must be a function (ctx, playerId, data)`);
  }
  const settings = def.settings ?? {};
  for (const [k, s] of Object.entries(settings)) {
    if (!s || !SETTING_TYPES.has(s.type)) throw new TypeError(`${def.id}: setting ${k} needs a type among ${[...SETTING_TYPES].join(", ")}`);
    if (s.type === "select" && (!Array.isArray(s.options) || !s.options.length)) throw new TypeError(`${def.id}: select setting ${k} needs options`);
    if (s.default === undefined) throw new TypeError(`${def.id}: setting ${k} needs a default`);
  }
  if (def.tickRate !== undefined && !(def.tickRate > 0 && def.tickRate <= 60)) throw new TypeError(`${def.id}: tickRate must be between 1 and 60`);
  if (def.bot !== undefined && typeof def.bot !== "function") throw new TypeError(`${def.id}: bot must be a function (view, api) => void`);
  return Object.freeze({
    allowLateJoin: false,
    maxBots: Math.max(0, maxPlayers - 1),
    ...def,
    name,
    minPlayers,
    maxPlayers,
    actions,
    settings,
    view: def.view ?? ((ctx) => ({ state: ctx.state })),
  });
}

/** Default values of a settings schema. */
export function defaultSettings(schema) {
  return Object.fromEntries(Object.entries(schema).map(([k, s]) => [k, s.default]));
}

/**
 * Merge host-provided settings into current ones, keeping only valid values.
 * Unknown keys and out-of-range values are ignored (never trusted).
 */
export function applySettings(schema, current, incoming) {
  const out = { ...current };
  if (!incoming || typeof incoming !== "object") return out;
  for (const [k, v] of Object.entries(incoming)) {
    const s = schema[k];
    if (!s) continue;
    if (s.type === "number") {
      const n = Number(v);
      if (!Number.isFinite(n)) continue;
      const min = s.min ?? -Infinity, max = s.max ?? Infinity;
      out[k] = Math.min(max, Math.max(min, s.integer === false ? n : Math.round(n)));
    } else if (s.type === "boolean") {
      if (typeof v === "boolean") out[k] = v;
    } else if (s.type === "select") {
      const opt = s.options.find((o) => (typeof o === "object" ? o.value : o) === v);
      if (opt !== undefined) out[k] = v;
    }
  }
  return out;
}

/** Cryptographically random helpers (fair dice for everyone). */
export const random = {
  int: (maxExclusive) => randomInt(maxExclusive),
  pick: (arr) => arr[randomInt(arr.length)],
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  },
};

/** Lowercase, strip accents and punctuation: compare free-text answers. */
export function normalizeText(s) {
  return String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’']/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Levenshtein distance, capped: returns cap+1 as soon as it is exceeded. */
export function editDistance(a, b, cap = 3) {
  a = String(a); b = String(b);
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > cap) return cap + 1;
    prev = cur;
  }
  return Math.min(prev[b.length], cap + 1);
}

/** Clean a display name: no control chars or markup, trimmed, max length. */
export function sanitizeName(s, max = 20) {
  return String(s ?? "").replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
}

/** Clean a chat message. */
export function sanitizeText(s, max = 300) {
  return String(s ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, max);
}
