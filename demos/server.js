/**
 * Demo server: all demo games on one engine.
 *   npm start  ->  http://127.0.0.1:3000
 */
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createEngine, configFromEnv, loadDotEnv } from "../src/index.js";
import lounge from "./games/lounge.js";
import plaza from "./games/plaza.js";
import fourInARow from "./games/four-in-a-row.js";
import quiz from "./games/quiz.js";

const here = dirname(fileURLToPath(import.meta.url));
loadDotEnv(join(here, "..", ".env"));
const config = configFromEnv();

export function createDemoServer(overrides = {}) {
  return createEngine({
    games: [lounge, plaza, fourInARow, quiz],
    secret: config.secret,
    devToolsToken: config.devToolsToken,
    voice: config.voice,
    static: [
      { prefix: "/", dir: join(here, "hub") },
      { prefix: "/assets/", dir: join(here, "..", "assets") },
      { prefix: "/docs/screenshots/", dir: join(here, "..", "docs", "screenshots") },
      ...["lounge", "plaza", "board", "quiz"].map((d) => ({ prefix: `/demos/${d}/`, dir: join(here, d) })),
    ],
    ...overrides,
  });
}

if (process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
  const engine = createDemoServer();
  const { url } = await engine.listen(config.port, config.host);
  console.log(`\n  Open ${url} in your browser.`);
  if (config.devToolsToken.length >= 8) console.log(`  Developer tools: ${url}/_dev?token=<your DEV_TOOLS_TOKEN>`);
  console.log("  Press Ctrl+C to stop.\n");
  const stop = async () => { await engine.close(); process.exit(0); };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}
