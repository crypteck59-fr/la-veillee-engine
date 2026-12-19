/**
 * Browser end-to-end tests (real pages, real WebSocket, real WebGL).
 * Needs Microsoft Edge or Google Chrome installed (uses playwright-core, no download).
 *
 *   npm run test:e2e                 # headless
 *   E2E_BROWSER=chrome npm run test:e2e
 *   E2E_SCREENSHOTS=1 npm run test:e2e   # also writes docs/screenshots/*.png
 */
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createDemoServer } from "../../demos/server.js";
import { createLogger } from "../../src/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const shots = join(here, "..", "..", "docs", "screenshots");
const SHOOT = process.env.E2E_SCREENSHOTS === "1";
const results = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function check(name, fn) {
  const t = Date.now();
  try { await fn(); results.push({ name, ok: true, ms: Date.now() - t }); console.log(`  ✔ ${name} (${Date.now() - t} ms)`); }
  catch (e) { results.push({ name, ok: false, error: e.message }); console.log(`  ✖ ${name}\n    ${e.message.split("\n")[0]}`); }
}
const assert = (c, m) => { if (!c) throw new Error(m); };

const engine = createDemoServer({ logger: createLogger("warn"), devToolsToken: "e2e-dev-token", secret: "e2e-secret-0123456789abcdef" });
const { url } = await engine.listen(0, "127.0.0.1");
const browser = await chromium.launch({
  channel: process.env.E2E_BROWSER === "chrome" ? "chrome" : "msedge",
  headless: process.env.E2E_HEADED !== "1",
  args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required",
    // Windows: use the real GPU; elsewhere (CI servers without GPU): software WebGL
    ...(process.platform === "win32" ? ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] : ["--enable-unsafe-swiftshader"])],
});
console.log(`E2E on ${url} with ${browser.browserType().name()} ${browser.version()}`);

/** New player = new browser context (own storage), with error capture. */
async function player(viewport = { width: 1366, height: 860 }) {
  const ctx = await browser.newContext({ viewport, permissions: ["microphone", "clipboard-read", "clipboard-write"] });
  const page = await ctx.newPage();
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") page.errors.push(m.text()); });
  return page;
}
async function enter(page, path, name) {
  await page.goto(url + path);
  await page.waitForSelector("#lve-name");
  await page.fill("#lve-name", name);
}
const roomOf = async (page) => (await page.locator(".chip.gold").first().textContent()).replace("Room ", "").trim();

if (SHOOT) mkdirSync(shots, { recursive: true });

await check("hub page loads with logo and 4 demos", async () => {
  const p = await player();
  await p.goto(url + "/");
  assert(await p.locator(".demo").count() === 4, "4 demo cards expected");
  assert(await p.locator("img[src='/assets/logo.svg']").count() >= 1, "logo");
  assert(!p.errors.length, p.errors.join("; "));
  await p.context().close();
});

await check("quiz: public room listed, second player joins, bot added, full game to ranking", async () => {
  const a = await player(), b = await player();
  await enter(a, "/demos/quiz/", "Alice");
  await a.click("[data-a=create-public]");
  await a.waitForSelector("[data-a=start]");
  const code = await roomOf(a);
  await enter(b, "/demos/quiz/", "Bruno");
  await b.waitForSelector(`[data-code=${code}]`, { timeout: 20000 });
  await b.click(`[data-code=${code}]`);
  await a.waitForFunction(() => document.querySelectorAll("#lve-players li").length === 2);
  await a.selectOption("[data-setting=questions]", "5");
  await a.fill("[data-setting=seconds]", "6"); await a.press("[data-setting=seconds]", "Tab");
  await a.click("[data-a=add-bot]");
  await a.waitForFunction(() => document.querySelectorAll("#lve-players li").length === 3);
  await a.click("[data-a=start]");
  for (let q = 1; q <= 5; q++) {
    await a.waitForSelector(".choice:not([disabled])", { timeout: 15000 });
    if (q === 2 && SHOOT) await a.screenshot({ path: join(shots, "quiz.png") });
    await a.click(".choice >> nth=0");
    await b.waitForSelector(".choice:not([disabled])", { timeout: 15000 }).then(() => b.click(".choice >> nth=1")).catch(() => {});
    await a.waitForSelector(".gain", { timeout: 15000 });
  }
  await a.waitForSelector(".ranking li", { timeout: 20000 });
  assert(await a.locator(".ranking li").count() === 3, "3 players in ranking");
  assert(!a.errors.length && !b.errors.length, [...a.errors, ...b.errors].join("; "));
  await a.context().close(); await b.context().close();
});

await check("board: 3D board renders, play against the bot until the end, restart", async () => {
  const a = await player();
  await enter(a, "/demos/board/", "Alice");
  await a.click("[data-a=create-private]");
  await a.waitForSelector("[data-a=add-bot]");
  await a.click("[data-a=add-bot]");
  await a.waitForFunction(() => document.querySelectorAll("#lve-players li").length === 2);
  await a.click("[data-a=start]");
  let moves = 0;
  for (let i = 0; i < 40; i++) {
    const ended = await a.locator("[data-a=restart]").count();
    if (ended) break;
    const btn = a.locator("[data-col]:not([disabled])");
    if (await btn.count()) {
      const order = [3, 2, 4, 1, 5, 0, 6];
      for (const c of order) { const el = a.locator(`[data-col="${c}"]:not([disabled])`); if (await el.count()) { await el.click(); moves++; break; } }
      if (moves === 3 && SHOOT) { await sleep(900); await a.screenshot({ path: join(shots, "board.png") }); }
    }
    await sleep(700);
  }
  assert(await a.locator("[data-a=restart]").count() === 1, "game should end with a Play again button");
  const turn = await a.locator("#turn").textContent();
  assert(/win|Draw/.test(turn), "result shown: " + turn);
  await a.click("[data-a=restart]");
  await a.waitForSelector("[data-a=start]");
  assert(!a.errors.length, a.errors.join("; "));
  await a.context().close();
});

let plazaFps = null;
await check("plaza: 3D avatars, keyboard moves the avatar on the server, bots wander", async () => {
  const a = await player();
  await enter(a, "/demos/plaza/", "Alice");
  await a.click("[data-a=create-public]");
  await a.waitForSelector(".stage canvas");
  const code = await roomOf(a);
  const room = engine.rooms.get(code);
  const me = [...room.players.values()][0].id;
  const before = { ...room.session.state.avatars[me] };
  await a.focus(".stage canvas");
  await a.keyboard.down("ArrowUp"); await sleep(900); await a.keyboard.up("ArrowUp");
  await sleep(300);
  const after = room.session.state.avatars[me];
  const moved = Math.hypot(after.x - before.x, after.z - before.z);
  assert(moved > 1, "avatar should have moved (moved " + moved.toFixed(2) + ")");
  // a bot joins through the dev tools API and starts walking
  const r = await fetch(`${url}/_dev/api/rooms/${code}/bots`, { method: "POST", headers: { "X-Dev-Token": "e2e-dev-token" }, body: JSON.stringify({ count: 2 }) });
  assert((await r.json()).added === 2, "2 bots added");
  await sleep(5000);
  plazaFps = await a.locator("#fps").textContent();
  if (SHOOT) await a.screenshot({ path: join(shots, "plaza.png") });
  assert(!a.errors.length, a.errors.join("; "));
  await a.context().close();
});

await check("lounge: invite link, chat, voice chat connects peer-to-peer (fake microphones)", async () => {
  const a = await player(), b = await player();
  await enter(a, "/demos/lounge/", "Alice");
  await a.click("[data-a=create-private]");
  await a.waitForSelector(".stage canvas");
  const code = await roomOf(a);
  await b.goto(url + "/demos/lounge/");
  await b.fill("#lve-name", "Bruno");
  await b.goto(url + "/demos/lounge/?room=" + code); // invitation link: name remembered -> joins directly
  await b.waitForSelector(".stage canvas", { timeout: 20000 });
  await a.fill("#lve-chat-in", "Hello Bruno <script>alert(1)</script>");
  await a.press("#lve-chat-in", "Enter");
  await b.waitForFunction(() => document.getElementById("lve-chat").textContent.includes("Hello Bruno <script>"));
  assert(await b.locator("#lve-chat script").count() === 0, "chat must be escaped");
  await a.click("[data-a=voice-join]");
  await b.click("[data-a=voice-join]");
  await a.waitForFunction(() => /1 connected/.test(document.getElementById("lve-voice").textContent), null, { timeout: 15000 });
  await b.waitForFunction(() => /1 connected/.test(document.getElementById("lve-voice").textContent), null, { timeout: 15000 });
  await a.click("[data-lounge=emote][data-i='2']");
  await a.click("[data-lounge=log]");
  await sleep(1500);
  if (SHOOT) await a.screenshot({ path: join(shots, "lounge.png") });
  assert(!a.errors.length && !b.errors.length, [...a.errors, ...b.errors].join("; "));
  await a.context().close(); await b.context().close();
});

await check("reconnection: reloading the page puts the player back in the same room", async () => {
  const a = await player(), b = await player();
  await enter(a, "/demos/quiz/", "Alice");
  await a.click("[data-a=create-private]");
  await a.waitForSelector("[data-a=start]");
  const code = await roomOf(a);
  await enter(b, "/demos/quiz/", "Bruno");
  await b.fill("#lve-code", code);
  await b.click("[data-a=join]");
  await b.waitForSelector("#lve-players");
  await b.reload();
  await b.waitForSelector("#lve-players", { timeout: 20000 });
  assert(await roomOf(b) === code, "same room after reload");
  await a.waitForFunction(() => document.querySelectorAll("#lve-players .dot.on").length === 2);
  assert(!a.errors.length && !b.errors.length, [...a.errors, ...b.errors].join("; "));
  await a.context().close(); await b.context().close();
});

await check("mobile layout (390x844, touch): quiz home and room are usable", async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const errs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(url + "/demos/plaza/");
  await p.fill("#lve-name", "Mobile");
  await p.tap("[data-a=create-private]");
  await p.waitForSelector(".stage canvas");
  const box = await p.locator(".stage canvas").boundingBox();
  assert(box.width <= 390, "canvas fits the screen width");
  await p.tap(".stage canvas", { position: { x: box.width * 0.5, y: box.height * 0.35 } });
  if (SHOOT) { await sleep(1500); await p.screenshot({ path: join(shots, "mobile-plaza.png") }); }
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  assert(!overflow, "no horizontal scroll");
  assert(!errs.length, errs.join("; "));
  await ctx.close();
});

if (SHOOT) {
  await check("screenshot: hub and dev tools", async () => {
    const p = await player();
    await p.goto(url + "/"); await sleep(500);
    await p.screenshot({ path: join(shots, "hub.png"), fullPage: false });
    const h = await player();
    await enter(h, "/demos/quiz/", "Host"); await h.click("[data-a=create-public]"); await h.waitForSelector("[data-a=add-bot]");
    await h.click("[data-a=add-bot]"); await sleep(300);
    await p.goto(url + "/_dev?token=e2e-dev-token"); await sleep(1500);
    await p.screenshot({ path: join(shots, "devtools.png") });
    await p.context().close(); await h.context().close();
  });
}

await browser.close();
await engine.close();
const failed = results.filter((r) => !r.ok);
const summary = { date: new Date().toISOString(), browser: `${browser.browserType().name()} ${process.env.E2E_BROWSER || "msedge"}`, passed: results.length - failed.length, failed: failed.length, plazaFps, results };
mkdirSync(join(here, "..", "..", "test-results"), { recursive: true });
writeFileSync(join(here, "..", "..", "test-results", "e2e.json"), JSON.stringify(summary, null, 2));
console.log(`\n${summary.passed} passed, ${summary.failed} failed. Plaza frame rate in the test browser: ${plazaFps}`);
process.exit(failed.length ? 1 : 0);
