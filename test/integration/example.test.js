import { test } from "node:test";
import assert from "node:assert/strict";
import { startEngine, client } from "../helpers.js";
import coinFlip from "../../examples/coin-flip/game.js";

test("coin-flip example from the guide works end to end", async () => {
  const engine = await startEngine([coinFlip]);
  const a = await (await client(engine)).hello();
  a.send({ type: "create", game: "coin-flip", name: "Ana" });
  await a.waitView();
  const tooFew = a.wait("error");
  a.send({ type: "start" });
  assert.match((await tooFew).message, /At least 2/);
  a.send({ type: "addBots", count: 1 });
  await a.waitView((v) => v.players.length === 2);
  a.send({ type: "start" });
  await a.waitView((v) => v.status === "playing");
  const bad = a.wait("error");
  a.send({ type: "action", name: "guess", data: { side: "edge" } });
  assert.match((await bad).message, /Heads or tails/);
  a.send({ type: "action", name: "guess", data: { side: "heads" } });
  const end = (await a.waitView((v) => v.status === "ended", 5000)).view;
  assert.ok(["heads", "tails"].includes(end.results.result));
  const me = end.players.find((p) => p.id === a.playerId);
  assert.equal(me.score, end.results.result === "heads" ? 1 : 0);
  await a.close();
  await engine.close();
});
