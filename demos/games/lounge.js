/**
 * Demo: "Lounge" — a social room. Shows public/private rooms, chat, ready
 * states, emotes and voice chat. There is no winner: it is a place to meet.
 */
import { defineGame } from "../../src/index.js";

const EMOTES = ["👋", "😂", "🔥", "👏", "❤️", "😮"];

export default defineGame({
  id: "lounge",
  name: "Lounge",
  minPlayers: 1,
  maxPlayers: 12,
  allowLateJoin: true,
  autoStart: true,
  setup: () => ({ ready: {}, emotes: [], logs: 0 }),
  actions: {
    ready(ctx, id) { ctx.state.ready[id] = !ctx.state.ready[id]; },
    emote(ctx, id, data) {
      const e = EMOTES[Number(data?.index)];
      if (!e) ctx.reject("Unknown emote.");
      ctx.state.emotes.push({ id, e, at: Date.now() });
      if (ctx.state.emotes.length > 20) ctx.state.emotes.shift();
    },
    /** Everyone can feed the shared campfire. */
    addLog(ctx) { ctx.state.logs = Math.min(99, ctx.state.logs + 1); },
  },
  onLeave(ctx, p) { delete ctx.state.ready[p.id]; },
  view: (ctx) => ({ ready: ctx.state.ready, emotes: ctx.state.emotes.slice(-8), logs: ctx.state.logs, emoteList: EMOTES }),
  bot(view, api) {
    // A friendly bot: says hello once, then sometimes sends an emote.
    api.once("hello", api.between(800, 2000), () => api.chat("Hello everyone!"));
    api.once("emote-" + Math.floor(Date.now() / 15000), api.between(3000, 9000), () => api.act("emote", { index: Math.floor(Math.random() * 6) }));
  },
});
