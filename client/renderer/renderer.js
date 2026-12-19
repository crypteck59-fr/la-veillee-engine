/**
 * Renderer 3D — a thin Three.js wrapper with adaptive quality for PC, tablet and phone.
 *
 *   import * as THREE from "three";          // import map -> /vendor/three/three.module.js
 *   const r = createRenderer({ THREE, canvas });
 *   r.onFrame((dt, time) => { ... });
 *   r.start();
 *
 * Quality levels: "high", "medium", "low". With quality "auto" the renderer
 * starts from a guess (phone/tablet -> medium) and steps down when the measured
 * frame rate stays low, so slow devices stay playable.
 */
export const QUALITY = {
  high: { pixelRatio: 2, shadows: true, shadowSize: 2048, antialias: true },
  medium: { pixelRatio: 1.5, shadows: true, shadowSize: 1024, antialias: true },
  low: { pixelRatio: 1, shadows: false, shadowSize: 512, antialias: false },
};
const ORDER = ["high", "medium", "low"];

export function isTouchDevice() {
  return typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
}

export function hasWebGL() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); }
  catch { return false; }
}

export function createRenderer({ THREE, canvas, quality = "auto", background = 0x0b1430, fov = 50, minFps = 40, onQualityChange } = {}) {
  if (!THREE) throw new Error("createRenderer needs THREE");
  const auto = quality === "auto";
  let level = auto ? (isTouchDevice() ? "medium" : "high") : quality;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: QUALITY[level].antialias, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(background);
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 500);
  const frameFns = new Set();
  const clock = new THREE.Clock();
  let running = false, raf = 0, time = 0;
  // frame-rate measurement
  let frames = 0, acc = 0, lowStreak = 0;
  const api = { THREE, scene, camera, renderer, fps: 0, get quality() { return level; } };

  function applyQuality() {
    const q = QUALITY[level];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
    renderer.shadowMap.enabled = q.shadows;
    scene.traverse((o) => {
      if (o.isLight && o.shadow) { o.castShadow = q.shadows && o.userData.castShadow !== false; o.shadow.mapSize.set(q.shadowSize, q.shadowSize); if (o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; } }
      if (o.material) { const mats = Array.isArray(o.material) ? o.material : [o.material]; for (const m of mats) m.needsUpdate = true; }
    });
    resize();
    if (onQualityChange) onQualityChange(level);
  }

  function resize() {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }

  function loop() {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.1, clock.getDelta());
    time += dt;
    for (const fn of frameFns) fn(dt, time);
    renderer.render(scene, camera);
    // adaptive quality: average FPS over 2-second windows
    frames++; acc += dt;
    if (acc >= 2) {
      api.fps = Math.round(frames / acc);
      frames = 0; acc = 0;
      if (auto && api.fps < minFps && level !== "low") {
        if (++lowStreak >= 2) { level = ORDER[ORDER.indexOf(level) + 1]; lowStreak = 0; applyQuality(); }
      } else lowStreak = 0;
    }
  }

  const onVisibility = () => { if (document.hidden) { cancelAnimationFrame(raf); clock.stop(); } else if (running) { clock.start(); loop(); } };
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
  if (ro) ro.observe(canvas); else window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", onVisibility);

  Object.assign(api, {
    onFrame(fn) { frameFns.add(fn); return () => frameFns.delete(fn); },
    start() { if (running) return; running = true; clock.start(); applyQuality(); loop(); },
    stop() { running = false; cancelAnimationFrame(raf); },
    setQuality(q) { if (!QUALITY[q]) return; level = q; applyQuality(); },
    resize,
    /** Objects under a screen point (clientX/clientY), nearest first. */
    pick(clientX, clientY, objects, recursive = true) {
      const rect = canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      const ray = new THREE.Raycaster();
      ray.setFromCamera(ndc, camera);
      return ray.intersectObjects(objects, recursive);
    },
    dispose() {
      api.stop();
      if (ro) ro.disconnect(); else window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); }); });
      renderer.dispose();
    },
  });
  resize();
  return api;
}
