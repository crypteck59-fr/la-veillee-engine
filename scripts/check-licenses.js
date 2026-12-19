/**
 * Lists every installed dependency (direct and transitive) with its licence,
 * and fails if one is not in the allowed list.
 *   npm run check:licenses
 */
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const ALLOWED = new Set(["MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "ISC", "0BSD", "CC0-1.0", "Unlicense", "BlueOak-1.0.0"]);
const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
const rows = [];
let bad = 0;
for (const [path, info] of Object.entries(lock.packages || {})) {
  if (!path) continue; // the project itself
  const name = path.replace(/^.*node_modules\//, "");
  let license = info.license;
  const pj = join(path, "package.json");
  if (!license && existsSync(pj)) { const p = JSON.parse(readFileSync(pj, "utf8")); license = p.license || (p.licenses && p.licenses.map((l) => l.type).join(" OR ")); }
  const kind = info.dev ? "dev" : info.optional ? "optional" : "runtime";
  // SPDX expression: "A OR B" needs one allowed licence, "A AND B" needs all of them
  const expr = String(license || "").replace(/[()]/g, "").trim();
  const ok = !!license && expr.split(/\s+OR\s+/).some((alt) => alt.split(/\s+AND\s+/).every((l) => ALLOWED.has(l.trim())));
  if (!ok) bad++;
  rows.push(`${ok ? "✔" : "✖"} ${name.padEnd(34)} ${String(info.version).padEnd(10)} ${String(license).padEnd(14)} ${kind}`);
}
console.log(rows.sort().join("\n"));
console.log(`\n${rows.length} packages, ${bad} with a licence outside: ${[...ALLOWED].join(", ")}`);
const own = JSON.parse(readFileSync("package.json", "utf8")).license;
console.log(`Project licence: ${own}`);
process.exit(bad ? 1 : 0);
