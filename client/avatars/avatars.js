/**
 * Avatar System — procedural low-poly avatars (no model files needed),
 * name plates, emotes, and smooth interpolation of server positions.
 *
 *   const avatars = new AvatarSystem(THREE, scene);
 *   client.on("view", (v) => avatars.sync(entries));   // [{ id, name, x, z, ry, color, moving, emote }]
 *   renderer.onFrame((dt, t) => avatars.update(dt, t));
 */
import { Clips, damp, dampAngle } from "../animation/animation.js";

/** Build one avatar. Returns a THREE.Group with userData helpers. */
export function createAvatar(THREE, { name = "", color = "#e8b84a", isBot = false } = {}) {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x141a33, roughness: 0.4 });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.55, 4, 12), mat);
  torso.position.y = 0.75; torso.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 14), mat);
  head.position.y = 1.5; head.castShadow = true;
  const eyeGeo = new THREE.SphereGeometry(0.045, 8, 6);
  const eyeL = new THREE.Mesh(eyeGeo, dark), eyeR = new THREE.Mesh(eyeGeo, dark);
  eyeL.position.set(-0.1, 1.55, 0.26); eyeR.position.set(0.1, 1.55, 0.26);
  const armGeo = new THREE.CapsuleGeometry(0.08, 0.38, 3, 8);
  const armL = new THREE.Mesh(armGeo, mat), armR = new THREE.Mesh(armGeo, mat);
  for (const [a, s] of [[armL, -1], [armR, 1]]) { a.geometry.translate(0, -0.22, 0); a.position.set(0.42 * s, 1.08, 0); a.castShadow = true; }
  body.add(torso, head, eyeL, eyeR, armL, armR);
  if (isBot) { // a small antenna tells bots apart
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.25, 6), dark);
    ant.position.y = 1.9;
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0x8fd8ff }));
    tip.position.y = 2.03;
    body.add(ant, tip);
  }
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.015;
  g.add(shadow);
  const label = makeLabel(THREE, name);
  label.position.y = 2.25;
  g.add(label);
  g.userData = { body, armL, armR, label, emoteSprite: null, emote: null, setName: (n) => updateLabel(THREE, label, n) };
  return g;
}

function drawLabel(ctx, text, emote) {
  const c = ctx.canvas;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.font = "600 44px system-ui, sans-serif";
  const w = Math.min(c.width - 8, ctx.measureText(text).width + 40);
  const x = (c.width - w) / 2;
  ctx.fillStyle = "rgba(11,20,48,0.78)";
  roundRect(ctx, x, 70, w, 58, 29); ctx.fill();
  ctx.strokeStyle = "rgba(232,184,74,0.85)"; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = "#f3f5ff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(text, c.width / 2, 100, c.width - 40);
  if (emote) { ctx.font = "60px system-ui, sans-serif"; ctx.fillText(emote, c.width / 2, 34); }
}
function makeLabel(THREE, text) {
  const canvas = document.createElement("canvas");
  canvas.width = 512; canvas.height = 136;
  const ctx = canvas.getContext("2d");
  drawLabel(ctx, text, null);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true }));
  sprite.scale.set(2.4, 0.64, 1);
  sprite.userData = { ctx, tex, text, emote: null };
  return sprite;
}
function updateLabel(THREE, sprite, text, emote = sprite.userData.emote) {
  if (sprite.userData.text === text && sprite.userData.emote === emote) return;
  sprite.userData.text = text; sprite.userData.emote = emote;
  drawLabel(sprite.userData.ctx, text, emote);
  sprite.userData.tex.needsUpdate = true;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export class AvatarSystem {
  constructor(THREE, scene, { reducedMotion = false } = {}) {
    this.THREE = THREE;
    this.scene = scene;
    this.reducedMotion = reducedMotion;
    this.avatars = new Map(); // id -> { group, target, state }
  }

  /** entries: [{ id, name, x, z, ry, color, moving, emote, isBot, isMe }] */
  sync(entries) {
    const seen = new Set();
    for (const e of entries) {
      seen.add(e.id);
      let a = this.avatars.get(e.id);
      if (!a) {
        const group = createAvatar(this.THREE, { name: e.name, color: e.color, isBot: e.isBot });
        group.position.set(e.x, 0, e.z);
        group.rotation.y = e.ry || 0;
        this.scene.add(group);
        a = { group, target: { x: e.x, z: e.z, ry: e.ry || 0 }, moving: false, t: Math.random() * 10, emote: null };
        this.avatars.set(e.id, a);
      }
      a.target.x = e.x; a.target.z = e.z; a.target.ry = e.ry || 0;
      a.moving = !!e.moving;
      const label = (e.isMe ? "★ " : "") + e.name;
      if (a.emote !== e.emote || a.group.userData.label.userData.text !== label) {
        a.emote = e.emote || null;
        updateLabel(this.THREE, a.group.userData.label, label, a.emote);
      }
    }
    for (const [id, a] of this.avatars) if (!seen.has(id)) { this.scene.remove(a.group); dispose(a.group); this.avatars.delete(id); }
  }

  update(dt) {
    for (const a of this.avatars.values()) {
      const g = a.group;
      // the server sends 15 updates/s; smoothing hides the steps
      g.position.x = damp(g.position.x, a.target.x, 12, dt);
      g.position.z = damp(g.position.z, a.target.z, 12, dt);
      g.rotation.y = dampAngle(g.rotation.y, a.target.ry, 10, dt);
      a.t += dt;
      const clip = this.reducedMotion ? Clips.idle(0) : a.emote ? Clips.wave(a.t) : a.moving ? Clips.walk(a.t) : Clips.idle(a.t);
      const { body, armL, armR } = g.userData;
      body.position.y = clip.bodyY;
      body.rotation.x = clip.tilt;
      armL.rotation.x = clip.armSwing;
      armR.rotation.x = clip.waveArm !== undefined ? 0 : -clip.armSwing;
      armR.rotation.z = clip.waveArm !== undefined ? clip.waveArm : 0;
    }
  }

  get(id) { return this.avatars.get(id)?.group || null; }
  clear() { for (const a of this.avatars.values()) { this.scene.remove(a.group); dispose(a.group); } this.avatars.clear(); }
}

function dispose(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
  });
}
