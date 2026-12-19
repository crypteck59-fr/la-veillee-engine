// Lounge demo: players sit around a 3D campfire, chat, send emotes and talk.
import * as THREE from "three";
import { createGameShell } from "/engine/ui/kit.js";
import { createRenderer, hasWebGL } from "/engine/renderer/renderer.js";
import { addNightLights, createGround, createStars, createCampfire, createOrbitCamera } from "/engine/renderer/scene-kit.js";
import { AvatarSystem } from "/engine/avatars/avatars.js";
import { prefersReducedMotion } from "/engine/animation/animation.js";

let scene3d = null;

function build(el) {
  el.innerHTML = `<div class="stage"><canvas aria-label="3D view of the campfire"></canvas><p class="hint muted">Drag to turn around the fire</p></div>
    <div class="controls row" id="controls"></div>`;
  if (!hasWebGL()) { el.querySelector(".stage").innerHTML = `<p class="muted" style="padding:2rem">3D is not available on this device. Chat and voice still work.</p>`; return null; }
  const canvas = el.querySelector("canvas");
  const reduced = prefersReducedMotion();
  const r = createRenderer({ THREE, canvas });
  addNightLights(THREE, r.scene);
  r.scene.add(createGround(THREE, { radius: 7 }), createStars(THREE));
  r.scene.fog = new THREE.Fog(0x0b1430, 25, 90);
  const fire = createCampfire(THREE, { reducedMotion: reduced });
  r.scene.add(fire);
  const avatars = new AvatarSystem(THREE, r.scene, { reducedMotion: reduced });
  const cam = createOrbitCamera(r.camera, canvas, { distance: 11, height: 0.55, angle: 0.4, minDistance: 5, maxDistance: 20 });
  cam.target.y = 0.8;
  r.onFrame((dt, t) => { fire.userData.update(dt, t); avatars.update(dt); cam.update(dt); });
  r.start();
  return { r, fire, avatars };
}

const shell = createGameShell({
  game: "lounge",
  title: "Lounge",
  tagline: "Meet around the campfire: public or private rooms, chat, emotes and voice chat.",
  renderGame(v, el, { esc }) {
    if (!el.querySelector(".stage")) scene3d = build(el);
    const g = v.view;
    if (scene3d) {
      const now = Date.now(), n = v.players.length;
      scene3d.avatars.sync(v.players.map((p, i) => {
        const a = (i / Math.max(1, n)) * Math.PI * 2, rad = 3.2;
        const x = Math.sin(a) * rad, z = Math.cos(a) * rad;
        const last = [...g.emotes].reverse().find((e) => e.id === p.id && now - e.at < 3500);
        return { id: p.id, name: p.name, x, z, ry: Math.atan2(-x, -z), color: ["#e8b84a", "#5fb3ff", "#ff7a9c", "#7ee08a", "#c49bff", "#ffa25f", "#4fd6c8", "#f2e86d"][i % 8], isBot: p.isBot, isMe: p.id === v.you, emote: last ? last.e : null, moving: false };
      }));
      scene3d.fire.userData.setIntensity(Math.min(1, 0.35 + g.logs * 0.05));
      // emotes fade after a few seconds even if no new view arrives
      clearTimeout(scene3d.fade); scene3d.fade = setTimeout(() => { if (shell.client.view) this.renderGame(shell.client.view, el, { esc }); }, 3600);
    }
    const ready = !!g.ready[v.you];
    const html = `<button class="btn${ready ? "" : " ghost"}" data-lounge="ready" aria-pressed="${ready}">${ready ? "✅ Ready" : "Ready?"}</button>
      <button class="btn ghost" data-lounge="log">🪵 Add a log (${g.logs})</button>
      <span class="emotes" role="group" aria-label="Emotes">${g.emoteList.map((e, i) => `<button class="btn ghost small" data-lounge="emote" data-i="${i}" aria-label="Send ${e}">${e}</button>`).join("")}</span>
      <span class="muted">${Object.values(g.ready).filter(Boolean).length}/${v.players.length} ready</span>`;
    const c = el.querySelector("#controls");
    if (c.__html !== html) { c.__html = html; c.innerHTML = html; }
  },
  onLeaveRoom() { if (scene3d) { clearTimeout(scene3d.fade); scene3d.r.dispose(); scene3d = null; } },
});

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-lounge]"); if (!b) return;
  const a = b.dataset.lounge;
  if (a === "ready") shell.client.act("ready");
  else if (a === "log") shell.client.act("addLog");
  else if (a === "emote") shell.client.act("emote", { index: Number(b.dataset.i) });
});
