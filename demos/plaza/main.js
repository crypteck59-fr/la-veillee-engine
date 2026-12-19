// Plaza demo: walk around a 3D square. Click/tap the ground to walk there, or use WASD / arrow keys.
import * as THREE from "three";
import { createGameShell } from "/engine/ui/kit.js";
import { createRenderer, hasWebGL } from "/engine/renderer/renderer.js";
import { addNightLights, createGround, createStars, createCampfire, createOrbitCamera } from "/engine/renderer/scene-kit.js";
import { AvatarSystem } from "/engine/avatars/avatars.js";
import { prefersReducedMotion, damp } from "/engine/animation/animation.js";

let s3 = null;

function decorate(scene, radius) {
  // lanterns around the plaza (simple procedural props)
  const pole = new THREE.MeshStandardMaterial({ color: 0x2b3560, roughness: 0.7 });
  const glow = new THREE.MeshBasicMaterial({ color: 0xffd98a });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, x = Math.cos(a) * (radius + 1.2), z = Math.sin(a) * (radius + 1.2);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.6, 8), pole);
    p.position.set(x, 1.3, z); p.castShadow = true;
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), glow);
    l.position.set(x, 2.7, z);
    scene.add(p, l);
  }
  // a few low-poly trees outside the walkable area
  const trunk = new THREE.MeshStandardMaterial({ color: 0x4a3322 }), leaves = new THREE.MeshStandardMaterial({ color: 0x1f4d3a, roughness: 0.9 });
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2, d = radius + 4 + Math.random() * 14;
    const t = new THREE.Group();
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 1.2, 6), trunk); tr.position.y = 0.6;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.9 + Math.random() * 0.5, 2.4 + Math.random(), 7), leaves); cone.position.y = 2.1;
    tr.castShadow = cone.castShadow = true;
    t.add(tr, cone); t.position.set(Math.cos(a) * d, 0, Math.sin(a) * d);
    scene.add(t);
  }
}

function build(el, client) {
  el.innerHTML = `<div class="stage"><canvas tabindex="0" aria-label="3D plaza. Click or tap the ground to walk there, or use the arrow keys."></canvas>
    <div class="hud"><span id="fps" class="chip">– fps</span><span id="quality" class="chip"></span></div>
    <p class="hint muted">Tap the ground to walk · WASD / arrows · drag to turn the camera</p></div>
    <div class="controls row" id="controls"></div>`;
  if (!hasWebGL()) { el.querySelector(".stage").innerHTML = `<p class="muted" style="padding:2rem">3D is not available on this device.</p>`; return null; }
  const canvas = el.querySelector("canvas");
  const reduced = prefersReducedMotion();
  const r = createRenderer({ THREE, canvas, onQualityChange: (q) => { const e = document.getElementById("quality"); if (e) e.textContent = "quality: " + q; } });
  addNightLights(THREE, r.scene);
  const ground = createGround(THREE, { radius: 13 });
  r.scene.add(ground, createStars(THREE));
  r.scene.fog = new THREE.Fog(0x0b1430, 30, 110);
  decorate(r.scene, 13);
  const fire = createCampfire(THREE, { reducedMotion: reduced });
  r.scene.add(fire);
  const avatars = new AvatarSystem(THREE, r.scene, { reducedMotion: reduced });
  const cam = createOrbitCamera(r.camera, canvas, { distance: 16, height: 0.7, angle: 0.5 });
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.38, 24), new THREE.MeshBasicMaterial({ color: 0xe8b84a, transparent: true, opacity: 0 }));
  marker.rotation.x = -Math.PI / 2; marker.position.y = 0.03;
  r.scene.add(marker);

  canvas.addEventListener("click", (e) => {
    if (cam.wasDrag()) return;
    const hit = r.pick(e.clientX, e.clientY, [ground.userData.walkable], false)[0];
    if (!hit) return;
    client.act("moveTo", { x: hit.point.x, z: hit.point.z });
    marker.position.x = hit.point.x; marker.position.z = hit.point.z; marker.material.opacity = 0.9;
  });
  // keyboard: send a direction only when it changes (relative to the camera)
  const keys = new Set();
  let lastDir = "";
  const sendDir = () => {
    let x = 0, z = 0;
    if (keys.has("up")) z -= 1; if (keys.has("down")) z += 1; if (keys.has("left")) x -= 1; if (keys.has("right")) x += 1;
    let dir = null;
    if (x || z) { // rotate by camera angle so "up" always goes away from the camera
      const fwd = new THREE.Vector3(); r.camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
      const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
      const v = right.multiplyScalar(x).add(fwd.multiplyScalar(-z));
      dir = { x: +v.x.toFixed(3), z: +v.z.toFixed(3) };
    }
    const k = JSON.stringify(dir);
    if (k !== lastDir) { lastDir = k; client.act("steer", dir); }
  };
  const map = { ArrowUp: "up", KeyW: "up", KeyZ: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", KeyQ: "left", ArrowRight: "right", KeyD: "right" };
  const onKey = (down) => (e) => {
    if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
    const k = map[e.code]; if (!k) return;
    e.preventDefault();
    if (down) keys.add(k); else keys.delete(k);
    sendDir();
  };
  const kd = onKey(true), ku = onKey(false);
  window.addEventListener("keydown", kd); window.addEventListener("keyup", ku);

  let fpsT = 0;
  r.onFrame((dt, t) => {
    fire.userData.update(dt, t);
    avatars.update(dt);
    const me = avatars.get(client.playerId);
    if (me) { cam.target.x = damp(cam.target.x, me.position.x, 4, dt); cam.target.z = damp(cam.target.z, me.position.z, 4, dt); }
    cam.update(dt);
    marker.material.opacity = Math.max(0, marker.material.opacity - dt * 0.8);
    if ((fpsT += dt) > 1) { fpsT = 0; const f = document.getElementById("fps"); if (f) f.textContent = r.fps ? r.fps + " fps" : "measuring…"; }
  });
  r.start();
  return { r, avatars, cleanup: () => { window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); } };
}

const shell = createGameShell({
  game: "plaza",
  title: "Plaza",
  tagline: "Walk around a 3D square with other players. Movement is computed by the server, 15 times per second.",
  renderGame(v, el) {
    if (!el.querySelector(".stage")) s3 = build(el, shell.client);
    const g = v.view;
    if (s3) s3.avatars.sync(v.players.filter((p) => g.avatars[p.id]).map((p) => ({ id: p.id, name: p.name, isBot: p.isBot, isMe: p.id === v.you, ...g.avatars[p.id] })));
    const c = el.querySelector("#controls");
    const html = `<span class="emotes" role="group" aria-label="Emotes">${g.emoteList.map((e, i) => `<button class="btn ghost small" data-plaza="${i}" aria-label="Emote ${e}">${e}</button>`).join("")}</span>
      <span class="muted">${v.players.length} on the plaza</span>`;
    if (c.__html !== html) { c.__html = html; c.innerHTML = html; }
  },
  onLeaveRoom() { if (s3) { s3.cleanup(); s3.r.dispose(); s3 = null; } },
});

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-plaza]"); if (b) shell.client.act("emote", { index: Number(b.dataset.plaza) });
});
