/**
 * Scene kit — ready-made, fully procedural scene pieces (no external assets):
 * night lighting, ground, starry sky, campfire with flickering light, orbit camera.
 */
import { damp } from "../animation/animation.js";

export function addNightLights(THREE, scene, { shadows = true } = {}) {
  const hemi = new THREE.HemisphereLight(0x8fa6ff, 0x1a1408, 0.55);
  const moon = new THREE.DirectionalLight(0xbfd0ff, 0.9);
  moon.position.set(-12, 20, 8);
  moon.castShadow = shadows;
  const s = moon.shadow.camera; s.left = -18; s.right = 18; s.top = 18; s.bottom = -18; s.near = 1; s.far = 60;
  moon.shadow.bias = -0.0005;
  scene.add(hemi, moon);
  return { hemi, moon };
}

export function createGround(THREE, { radius = 16, color = 0x1d2b4f, ring = 0xe8b84a } = {}) {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 64), new THREE.MeshStandardMaterial({ color, roughness: 0.95 }));
  disc.rotation.x = -Math.PI / 2;
  disc.receiveShadow = true;
  disc.name = "ground";
  const edge = new THREE.Mesh(new THREE.RingGeometry(radius - 0.25, radius, 96), new THREE.MeshBasicMaterial({ color: ring, transparent: true, opacity: 0.55 }));
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = 0.01;
  const outer = new THREE.Mesh(new THREE.CircleGeometry(radius * 6, 48), new THREE.MeshStandardMaterial({ color: 0x0e1834, roughness: 1 }));
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.02;
  outer.receiveShadow = true;
  g.add(outer, disc, edge);
  g.userData.walkable = disc;
  return g;
}

export function createStars(THREE, { count = 600, radius = 120 } = {}) {
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const u = Math.random(), v = Math.random() * 0.45 + 0.05; // upper hemisphere only
    const theta = u * Math.PI * 2, phi = Math.acos(1 - v);
    pos[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = radius * Math.cos(phi);
    pos[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xfff3d1, size: 0.6, sizeAttenuation: true, transparent: true, opacity: 0.85 }));
}

/** A low-poly campfire. Call fire.update(dt, time) every frame; fire.setIntensity(0..1). */
export function createCampfire(THREE, { reducedMotion = false } = {}) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.9 });
  for (let i = 0; i < 5; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.1, 7), wood);
    log.rotation.z = Math.PI / 2.6;
    log.rotation.y = (i / 5) * Math.PI * 2;
    log.position.y = 0.18;
    log.castShadow = true;
    g.add(log);
  }
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x59617a, roughness: 1 });
  for (let i = 0; i < 9; i++) {
    const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16 + Math.random() * 0.05, 0), stoneMat);
    const a = (i / 9) * Math.PI * 2;
    st.position.set(Math.cos(a) * 0.75, 0.08, Math.sin(a) * 0.75);
    st.castShadow = true; st.receiveShadow = true;
    g.add(st);
  }
  const flames = [];
  const colors = [0xffd36b, 0xffa03a, 0xff6a2a];
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.32 - i * 0.07, 0.9 + i * 0.25, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: colors[i], transparent: true, opacity: 0.85 - i * 0.15, depthWrite: false, side: THREE.DoubleSide }));
    f.position.y = 0.55 + i * 0.12;
    f.rotation.y = i;
    flames.push(f); g.add(f);
  }
  const light = new THREE.PointLight(0xffa654, 3.2, 14, 1.6);
  light.position.y = 1.2;
  light.castShadow = true;
  light.userData.castShadow = true;
  g.add(light);
  let intensity = 0.7, shown = 0.7;
  g.userData.update = (dt, t) => {
    shown = damp(shown, intensity, 3, dt);
    const flick = reducedMotion ? 0 : Math.sin(t * 11) * 0.06 + Math.sin(t * 17.3) * 0.04;
    light.intensity = (1.5 + shown * 3) * (1 + flick);
    flames.forEach((f, i) => {
      const s = (0.55 + shown * 0.7) * (1 + (reducedMotion ? 0 : Math.sin(t * (7 + i * 3) + i) * 0.08));
      f.scale.set(s, s * (1 + i * 0.1), s);
      if (!reducedMotion) f.rotation.y += dt * (0.6 + i * 0.4);
    });
  };
  g.userData.setIntensity = (v) => { intensity = Math.max(0, Math.min(1, v)); };
  return g;
}

/**
 * A simple orbit camera driven by drag / touch / wheel, always looking at a target.
 * Returns { update(dt), target, set({ distance, angle, height }) }.
 */
export function createOrbitCamera(camera, element, { distance = 18, angle = 0.6, height = 0.75, minDistance = 6, maxDistance = 40 } = {}) {
  const st = { distance, angle, height, tDistance: distance, tAngle: angle, tHeight: height };
  const target = { x: 0, y: 0, z: 0 };
  let drag = null, lastMoved = 0;
  const pointers = new Map();
  element.addEventListener("pointerdown", (e) => { pointers.set(e.pointerId, e); drag = { x: e.clientX, y: e.clientY, moved: 0 }; });
  window.addEventListener("pointerup", (e) => { pointers.delete(e.pointerId); if (!pointers.size) { lastMoved = drag ? drag.moved : 0; drag = null; } });
  window.addEventListener("pointermove", (e) => {
    if (!drag || !pointers.has(e.pointerId)) return;
    if (pointers.size === 2) { // pinch
      const prev = pointers.get(e.pointerId); pointers.set(e.pointerId, e);
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      if (drag.pinch) st.tDistance = clamp(st.tDistance * (drag.pinch / d), minDistance, maxDistance);
      drag.pinch = d; void prev; return;
    }
    pointers.set(e.pointerId, e);
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    drag.x = e.clientX; drag.y = e.clientY;
    if (drag.moved > 6) { st.tAngle -= dx * 0.008; st.tHeight = clamp(st.tHeight + dy * 0.004, 0.25, 1.35); }
  });
  element.addEventListener("wheel", (e) => { e.preventDefault(); st.tDistance = clamp(st.tDistance * (1 + Math.sign(e.deltaY) * 0.1), minDistance, maxDistance); }, { passive: false });
  return {
    target,
    /** True if the last pointer gesture was a drag (not a tap). */
    wasDrag: () => (drag ? drag.moved : lastMoved) > 6,
    set(o) { Object.assign(st, { tDistance: o.distance ?? st.tDistance, tAngle: o.angle ?? st.tAngle, tHeight: o.height ?? st.tHeight }); },
    update(dt) {
      st.distance = damp(st.distance, st.tDistance, 8, dt);
      st.angle = damp(st.angle, st.tAngle, 8, dt);
      st.height = damp(st.height, st.tHeight, 8, dt);
      const r = st.distance * Math.cos(st.height);
      camera.position.set(target.x + Math.sin(st.angle) * r, target.y + st.distance * Math.sin(st.height), target.z + Math.cos(st.angle) * r);
      camera.lookAt(target.x, target.y, target.z);
    },
  };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
