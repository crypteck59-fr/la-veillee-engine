// Run: node examples/coin-flip/server.js  then open http://127.0.0.1:3001
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createEngine } from "../../src/index.js"; // in your project: from "la-veillee-engine"
import coinFlip from "./game.js";

const here = dirname(fileURLToPath(import.meta.url));
const engine = createEngine({ games: [coinFlip], static: [{ prefix: "/", dir: join(here, "public") }] });
await engine.listen(Number(process.env.PORT) || 3001);
