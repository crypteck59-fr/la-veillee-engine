# Your first game

This guide builds **Coin Flip**: every player guesses heads or tails, then the coin is flipped.
The finished code is in [`examples/coin-flip`](../examples/coin-flip) and is covered by an automated test
(`test/integration/example.test.js`).

## 1. Create a project

```bash
mkdir coin-flip && cd coin-flip
npm init -y
npm pkg set type=module
npm install github:crypteck59-fr/la-veillee-engine
```

## 2. Describe the game (server side)

A game is an object passed to `defineGame()`. The engine handles rooms, players, connections, the lobby, timers and
broadcasting. You only write the rules.

```js
// game.js
import { defineGame } from "la-veillee-engine";

export default defineGame({
  id: "coin-flip",          // lowercase letters, digits and dashes
  name: "Coin Flip",
  minPlayers: 2,            // the host cannot start with fewer players (bots count)
  maxPlayers: 8,

  // initial state, created with the room and again after each "Play again"
  setup: () => ({ guesses: {} }),

  // actions that players can send: client.act("guess", { side: "heads" })
  actions: {
    guess(ctx, playerId, data) {
      if (ctx.status !== "playing") ctx.reject("Wait for the host to start.");
      const side = data?.side;                            // never trust client data
      if (!["heads", "tails"].includes(side)) ctx.reject("Heads or tails?");
      ctx.state.guesses[playerId] = side;
      if (Object.keys(ctx.state.guesses).length === ctx.players.length) {
        const result = ctx.random.pick(["heads", "tails"]);
        for (const [id, g] of Object.entries(ctx.state.guesses)) if (g === result) ctx.addScore(id, 1);
        ctx.end({ result });                              // everyone sees results
      }
    },
  },

  // what ONE player is allowed to see; the rest of the state never leaves the server
  view: (ctx, playerId) => ({ myGuess: ctx.state.guesses[playerId] ?? null, guessed: Object.keys(ctx.state.guesses).length }),

  // optional: a bot gets the same view as a human and acts through the same rules
  bot(view, api) {
    if (view.status === "playing" && view.view.myGuess === null)
      api.once("guess", api.between(500, 1500), () => api.act("guess", { side: Math.random() < 0.5 ? "heads" : "tails" }));
  },
});
```

What happens:
- `ctx.reject(message)` refuses the action; only the player who sent it gets the message.
- After every action, each player automatically receives a new view.
- `ctx.end(results)` moves the room to `ended`; the host can send `restart` to go back to the lobby.

## 3. Start the server

```js
// server.js
import { createEngine } from "la-veillee-engine";
import coinFlip from "./game.js";

const engine = createEngine({ games: [coinFlip], static: [{ prefix: "/", dir: "public" }] });
await engine.listen(3000);
```

The engine serves its browser SDK at `/engine/` and Three.js at `/vendor/three/`.

## 4. Write the page (client side)

```html
<!-- public/index.html -->
<div id="app">Connecting…</div>
<script type="module">
  import { EngineClient, escapeHtml as esc } from "/engine/engine-client.js";
  const client = new EngineClient({ game: "coin-flip" });
  const app = document.getElementById("app");

  client.on("home", () => {           // not in a room
    app.innerHTML = `<input id="name" placeholder="Your name"> <button id="create">Create</button>
                     <input id="code" placeholder="CODE"> <button id="join">Join</button>`;
    document.getElementById("create").onclick = () => client.create({ name: document.getElementById("name").value });
    document.getElementById("join").onclick = () => client.join(document.getElementById("code").value, document.getElementById("name").value);
  });

  client.on("view", (v) => {          // in a room: v = engine data + v.view (your game's view)
    if (v.status === "lobby") app.innerHTML = `Room ${v.code} — ${v.players.length} players ` + (v.isHost ? `<button id="start">Start</button>` : "");
    if (v.status === "playing") app.innerHTML = v.view.myGuess ? `Waiting for others…` : `<button data-s="heads">Heads</button><button data-s="tails">Tails</button>`;
    if (v.status === "ended") app.innerHTML = `It was ${esc(v.results.result)}!`;
    app.querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => client.act("guess", { side: b.dataset.s })));
    document.getElementById("start")?.addEventListener("click", () => client.start());
  });

  client.on("error", (e) => alert(e.message));
  client.connect();
</script>
```

Always escape player-provided text (`escapeHtml`) before inserting it in HTML.

## 5. Play

```bash
node server.js
```

Open <http://127.0.0.1:3000> in two browser windows… or in one window: the example page adds an "Add a bot" button
(`client.addBots(1)`, host only) so you can play alone.

> Two tabs of the same browser share `localStorage`, so by default they are the **same** player (the newest tab wins).
> For local testing use `new EngineClient({ storage: tabStorage() })` — one identity per tab — as the demos do.

## Going further

- **Timed phases**: `ctx.setPhase("question", { duration: 15, onEnd: (ctx) => reveal(ctx) })`. The host can pause;
  the timer resumes where it stopped. See `demos/games/quiz.js`.
- **Turns**: store the current seat in the state and check it in actions. See `demos/games/four-in-a-row.js`.
- **Real-time movement**: `tickRate: 15` plus a `tick(ctx, dt)` function. See `demos/games/plaza.js`.
- **Settings**: `settings: { rounds: { type: "number", min: 1, max: 20, default: 5 } }`; the host changes them in the
  lobby, the engine validates them.
- **Ready-made UI**: `createGameShell()` from `/engine/ui/kit.js` gives you the home screen, room list, lobby, chat and
  voice panel; you only draw the game area. All four demos use it.
- Full reference: [api.md](api.md).
