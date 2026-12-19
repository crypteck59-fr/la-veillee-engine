// The smallest complete game: everyone guesses heads or tails, then the coin is flipped.
import { defineGame } from "../../src/index.js"; // in your project: from "la-veillee-engine"

export default defineGame({
  id: "coin-flip",
  name: "Coin Flip",
  minPlayers: 2,
  maxPlayers: 8,
  setup: () => ({ guesses: {} }),
  actions: {
    guess(ctx, playerId, data) {
      if (ctx.status !== "playing") ctx.reject("Wait for the host to start.");
      const side = data?.side;
      if (!["heads", "tails"].includes(side)) ctx.reject("Heads or tails?");
      ctx.state.guesses[playerId] = side;
      if (Object.keys(ctx.state.guesses).length === ctx.players.length) {
        const result = ctx.random.pick(["heads", "tails"]);
        for (const [id, g] of Object.entries(ctx.state.guesses)) if (g === result) ctx.addScore(id, 1);
        ctx.end({ result });
      }
    },
  },
  // each player only learns their own guess until the end
  view: (ctx, playerId) => ({ myGuess: ctx.state.guesses[playerId] ?? null, guessed: Object.keys(ctx.state.guesses).length }),
  // optional: a bot that guesses at random
  bot(view, api) {
    if (view.status === "playing" && view.view.myGuess === null) api.once("guess", api.between(500, 1500), () => api.act("guess", { side: Math.random() < 0.5 ? "heads" : "tails" }));
  },
});
