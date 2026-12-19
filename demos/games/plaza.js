/**
 * Demo: "Plaza" — walk around a 3D square with other players.
 * Real-time game: the server moves avatars 15 times per second and only sends
 * views when something moved (tickRate). The server is authoritative: clients
 * send where they want to go, never where they are.
 */
import { defineGame } from "../../src/index.js";

const RADIUS = 13;      // walkable disc
const SPEED = 4.2;      // units per second
const COLORS = ["#e8b84a", "#5fb3ff", "#ff7a9c", "#7ee08a", "#c49bff", "#ffa25f", "#4fd6c8", "#f2e86d"];
const EMOTES = ["👋", "😂", "🔥", "👏", "❤️", "💃"];

const clampToPlaza = (x, z) => {
  const d = Math.hypot(x, z);
  return d > RADIUS ? [(x / d) * RADIUS, (z / d) * RADIUS] : [x, z];
};
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export default defineGame({
  id: "plaza",
  name: "Plaza",
  minPlayers: 1,
  maxPlayers: 16,
  allowLateJoin: true,
  autoStart: true,
  tickRate: 15,
  setup: () => ({ avatars: {} }),
  onJoin(ctx, p) {
    const used = new Set(Object.values(ctx.state.avatars).map((a) => a.color));
    const color = COLORS.find((c) => !used.has(c)) || ctx.random.pick(COLORS);
    const angle = ctx.random.int(360) * (Math.PI / 180);
    const x = Math.cos(angle) * 4, z = Math.sin(angle) * 4;
    ctx.state.avatars[p.id] = { x, z, tx: x, tz: z, dir: null, ry: 0, color, emote: null, emoteAt: 0, moving: false };
  },
  onLeave(ctx, p) { delete ctx.state.avatars[p.id]; },
  actions: {
    /** Click/tap on the ground. */
    moveTo(ctx, id, data) {
      const a = ctx.state.avatars[id]; if (!a) return;
      [a.tx, a.tz] = clampToPlaza(num(data?.x), num(data?.z));
      a.dir = null;
    },
    /** Keyboard / joystick: a direction, or null to stop. */
    steer(ctx, id, data) {
      const a = ctx.state.avatars[id]; if (!a) return;
      if (!data || (!data.x && !data.z)) { a.dir = null; a.tx = a.x; a.tz = a.z; return; }
      const l = Math.hypot(num(data.x), num(data.z)) || 1;
      a.dir = { x: num(data.x) / l, z: num(data.z) / l };
    },
    emote(ctx, id, data) {
      const a = ctx.state.avatars[id]; const e = EMOTES[Number(data?.index)];
      if (!a || !e) ctx.reject("Unknown emote.");
      a.emote = e; a.emoteAt = Date.now();
    },
  },
  tick(ctx, dt) {
    const now = Date.now();
    for (const a of Object.values(ctx.state.avatars)) {
      let moved = false;
      if (a.dir) {
        const [nx, nz] = clampToPlaza(a.x + a.dir.x * SPEED * dt, a.z + a.dir.z * SPEED * dt);
        moved = nx !== a.x || nz !== a.z;
        a.ry = Math.atan2(a.dir.x, a.dir.z);
        a.x = nx; a.z = nz; a.tx = nx; a.tz = nz;
      } else {
        const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
        if (d > 0.01) {
          const step = Math.min(d, SPEED * dt);
          a.x += (dx / d) * step; a.z += (dz / d) * step;
          a.ry = Math.atan2(dx, dz);
          moved = true;
        }
      }
      if (moved !== a.moving) { a.moving = moved; ctx.markDirty(); }
      if (moved) ctx.markDirty();
      if (a.emote && now - a.emoteAt > 3000) { a.emote = null; ctx.markDirty(); }
    }
  },
  view: (ctx) => {
    const out = {};
    for (const [id, a] of Object.entries(ctx.state.avatars)) out[id] = { x: +a.x.toFixed(2), z: +a.z.toFixed(2), ry: +a.ry.toFixed(2), color: a.color, emote: a.emote, moving: a.moving };
    return { avatars: out, radius: RADIUS, emoteList: EMOTES };
  },
  bot(view, api) {
    // Wander: pick a random spot every few seconds.
    api.once("walk-" + Math.floor(Date.now() / 4000), api.between(500, 3500), () => {
      const r = Math.random() * RADIUS * 0.9, a = Math.random() * Math.PI * 2;
      api.act("moveTo", { x: Math.cos(a) * r, z: Math.sin(a) * r });
    });
  },
});
