// Four in a Row demo: a 3D board. Click a column (or use the buttons / keys 1-7) to drop a disc.
import * as THREE from "three";
import { createGameShell } from "/engine/ui/kit.js";
import { createRenderer, hasWebGL } from "/engine/renderer/renderer.js";
import { addNightLights, createOrbitCamera } from "/engine/renderer/scene-kit.js";
import { Animator, Easing, prefersReducedMotion } from "/engine/animation/animation.js";

const COLORS = [0xe8b84a, 0x5fb3ff];
const NAMES = ["Gold", "Blue"];
const STEP = 1.1; // distance between cells
let b3 = null;

function cellPos(r, c, rows, cols) { return { x: (c - (cols - 1) / 2) * STEP, y: ((rows - 1) - r) * STEP + 0.8 }; }

function build(el, client) {
  el.innerHTML = `<div class="stage"><canvas aria-label="3D board"></canvas><div class="turn" id="turn" aria-live="polite"></div></div>
    <div class="controls"><div class="cols row" id="cols" role="group" aria-label="Columns"></div><p class="muted" id="info" style="margin:.5rem 0 0"></p></div>`;
  if (!hasWebGL()) { el.querySelector(".stage").innerHTML = `<div class="turn" id="turn"></div><p class="muted" style="padding:1rem">3D is not available: use the column buttons.</p>`; return null; }
  const canvas = el.querySelector("canvas");
  const reduced = prefersReducedMotion();
  const r = createRenderer({ THREE, canvas, background: 0x0b1430 });
  addNightLights(THREE, r.scene);
  const fill = new THREE.DirectionalLight(0xfff0d0, 1.6); fill.position.set(2, 8, 12); r.scene.add(fill);
  r.scene.add(new THREE.AmbientLight(0x8090c0, 0.6));
  const rows = 6, cols = 7;
  // board: a panel with "holes" (dark discs) and a frame
  const board = new THREE.Group();
  const panel = new THREE.Mesh(new THREE.BoxGeometry(cols * STEP + 0.5, rows * STEP + 0.5, 0.3), new THREE.MeshStandardMaterial({ color: 0x2a55c4, roughness: 0.4, metalness: 0.1 }));
  panel.position.y = (rows - 1) * STEP / 2 + 0.8; panel.position.z = -0.25; panel.receiveShadow = true; panel.castShadow = true;
  board.add(panel);
  const holeMat = new THREE.MeshStandardMaterial({ color: 0x08102a, roughness: 1 });
  for (let rr = 0; rr < rows; rr++) for (let c = 0; c < cols; c++) {
    const h = new THREE.Mesh(new THREE.CircleGeometry(0.42, 28), holeMat);
    const p = cellPos(rr, c, rows, cols); h.position.set(p.x, p.y, -0.09); board.add(h);
  }
  const feet = new THREE.Mesh(new THREE.BoxGeometry(cols * STEP + 1.6, 0.25, 1.6), new THREE.MeshStandardMaterial({ color: 0x2b3560 }));
  feet.position.y = 0.12; feet.receiveShadow = true; board.add(feet);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.MeshStandardMaterial({ color: 0x0e1834 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  r.scene.add(board, floor);
  // invisible column hit boxes + hover highlight
  const hits = [];
  for (let c = 0; c < cols; c++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(STEP, rows * STEP + 1.5, 1), new THREE.MeshBasicMaterial({ visible: false }));
    const p = cellPos(0, c, rows, cols); m.position.set(p.x, (rows - 1) * STEP / 2 + 1.2, 0); m.userData.col = c;
    hits.push(m); r.scene.add(m);
  }
  const ghost = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.18, 28), new THREE.MeshStandardMaterial({ color: COLORS[0], transparent: true, opacity: 0.5 }));
  ghost.rotation.x = Math.PI / 2; ghost.visible = false; r.scene.add(ghost);
  const discGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.18, 28);
  const discMats = COLORS.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.3, metalness: 0.25, emissive: c, emissiveIntensity: 0.3 }));
  const discs = new Map(); // "r,c" -> mesh
  const anim = new Animator();
  const cam = createOrbitCamera(r.camera, canvas, { distance: 13, height: 0.25, angle: 0, minDistance: 8, maxDistance: 22 });
  cam.target.y = 3.6;
  let hoverCol = -1;
  canvas.addEventListener("pointermove", (e) => {
    const h = r.pick(e.clientX, e.clientY, hits, false)[0];
    hoverCol = h ? h.object.userData.col : -1;
  });
  canvas.addEventListener("pointerleave", () => { hoverCol = -1; });
  canvas.addEventListener("click", (e) => {
    if (cam.wasDrag()) return;
    const h = r.pick(e.clientX, e.clientY, hits, false)[0];
    if (h) client.act("drop", { col: h.object.userData.col });
  });
  r.onFrame((dt) => {
    anim.update(dt);
    cam.update(dt);
    const v = client.view;
    const myTurn = v && v.status === "playing" && v.view.mySeat === v.view.turn;
    ghost.visible = myTurn && hoverCol >= 0;
    if (ghost.visible) { const p = cellPos(-1, hoverCol, rows, cols); ghost.position.set(p.x, p.y + 0.1, 0.1); ghost.material.color.setHex(COLORS[v.view.mySeat]); }
  });
  r.start();

  function sync(v) {
    const g = v.view.grid;
    for (const [k, m] of discs) { const [rr, c] = k.split(",").map(Number); if (!g[rr] || g[rr][c] === null) { r.scene.remove(m); discs.delete(k); } }
    for (let rr = 0; rr < rows; rr++) for (let c = 0; c < cols; c++) {
      const who = g[rr][c]; const k = rr + "," + c;
      if (who === null || discs.has(k)) continue;
      const m = new THREE.Mesh(discGeo, discMats[who]);
      m.rotation.x = Math.PI / 2; m.castShadow = true;
      const p = cellPos(rr, c, rows, cols);
      m.position.set(p.x, reduced ? p.y : cellPos(-1, c, rows, cols).y + 0.5, 0.02);
      r.scene.add(m); discs.set(k, m);
      if (!reduced) anim.tween(m.position, { y: p.y }, { duration: 0.35 + rr * 0.06, easing: Easing.outBounce });
    }
    const win = v.view.winLine || [];
    for (const [k, m] of discs) {
      const isWin = win.some(([a, b]) => a + "," + b === k);
      m.scale.setScalar(isWin ? 1.15 : 1);
    }
  }
  return { r, sync };
}

const shell = createGameShell({
  game: "four-in-a-row",
  title: "Four in a Row",
  tagline: "Line up four discs before your opponent. Play with a friend or against a bot.",
  renderGame(v, el, { esc }) {
    if (!el.querySelector(".stage")) b3 = build(el, shell.client);
    const g = v.view;
    if (b3 && g.grid) b3.sync(v);
    const seatName = (i) => esc(v.players.find((p) => p.id === g.seats[i])?.name || NAMES[i]);
    let turn = "";
    if (v.status === "lobby") turn = v.players.length < 2 ? "Waiting for a second player (or add a bot)…" : "Ready! The host can start.";
    else if (v.status === "playing") turn = g.mySeat === g.turn ? `<b>Your turn</b> (${NAMES[g.mySeat]}) · <span id="lve-timeleft"></span> s` : `${seatName(g.turn)} is playing (${NAMES[g.turn]})…`;
    else if (v.results) turn = v.results.draw ? "Draw!" : v.results.winner === v.you ? "🏆 You win!" : `🏆 ${esc(v.results.winnerName)} wins${v.results.forfeit ? " (opponent left)" : ""}`;
    const t = el.querySelector("#turn"); if (t.__html !== turn) { t.__html = turn; t.innerHTML = turn; }
    const can = v.status === "playing" && g.mySeat === g.turn;
    const cols = Array.from({ length: g.cols || 7 }, (_, c) => `<button class="btn small${can ? "" : " ghost"}" data-col="${c}" ${can && g.grid && g.grid[0][c] === null ? "" : "disabled"} aria-label="Drop in column ${c + 1}">${c + 1}</button>`).join("");
    const ce = el.querySelector("#cols"); if (ce.__html !== cols) { ce.__html = cols; ce.innerHTML = cols; }
    const info = g.mySeat >= 0 ? `You play <b style="color:${g.mySeat ? "#5fb3ff" : "#e8b84a"}">${NAMES[g.mySeat]}</b>. Keys 1–7 also work.` : v.status === "playing" ? "You are watching." : "";
    const ie = el.querySelector("#info"); if (ie.__html !== info) { ie.__html = info; ie.innerHTML = info; }
  },
  onLeaveRoom() { if (b3) { b3.r.dispose(); b3 = null; } },
});

document.addEventListener("click", (e) => { const b = e.target.closest("[data-col]"); if (b) shell.client.act("drop", { col: Number(b.dataset.col) }); });
document.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT") return;
  const n = Number(e.key); if (n >= 1 && n <= 7 && shell.client.view?.status === "playing") shell.client.act("drop", { col: n - 1 });
});
