// Regenerates docs/screenshots/*.png by running the browser tests with screenshots enabled.
import { spawnSync } from "node:child_process";
const r = spawnSync(process.execPath, ["test/e2e/run.js"], { stdio: "inherit", env: { ...process.env, E2E_SCREENSHOTS: "1" } });
process.exit(r.status ?? 1);
