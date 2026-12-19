/**
 * Animation System — tweens, easing and procedural clips.
 * Pure JavaScript (no DOM, no Three.js): works in browsers and in Node tests.
 *
 *   const anim = new Animator();
 *   anim.tween(mesh.position, { y: 2 }, { duration: 0.6, easing: Easing.outBack });
 *   // each frame:
 *   anim.update(dt);
 */
export const Easing = {
  linear: (t) => t,
  inQuad: (t) => t * t,
  outQuad: (t) => t * (2 - t),
  inOutQuad: (t) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t),
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outBack: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  outElastic: (t) => (t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
  outBounce: (t) => {
    const n1 = 7.5625, d1 = 2.75;
    if (t < 1 / d1) return n1 * t * t;
    if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
    if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
    return n1 * (t -= 2.625 / d1) * t + 0.984375;
  },
};

export class Tween {
  constructor(target, to, { duration = 0.5, delay = 0, easing = Easing.outCubic, onUpdate, onComplete } = {}) {
    this.target = target;
    this.to = to;
    this.from = null;
    this.duration = Math.max(0.0001, duration);
    this.delay = delay;
    this.easing = easing;
    this.onUpdate = onUpdate;
    this.onComplete = onComplete;
    this.elapsed = 0;
    this.done = false;
    this.promise = new Promise((r) => { this._resolve = r; });
  }
  /** Advance by dt seconds. Returns true when finished. */
  update(dt) {
    if (this.done) return true;
    this.elapsed += dt;
    if (this.elapsed < this.delay) return false;
    if (!this.from) this.from = Object.fromEntries(Object.keys(this.to).map((k) => [k, this.target[k]]));
    const t = Math.min(1, (this.elapsed - this.delay) / this.duration);
    const e = this.easing(t);
    for (const k of Object.keys(this.to)) this.target[k] = this.from[k] + (this.to[k] - this.from[k]) * e;
    if (this.onUpdate) this.onUpdate(e);
    if (t >= 1) { this.done = true; if (this.onComplete) this.onComplete(); this._resolve(); }
    return this.done;
  }
  stop() { this.done = true; this._resolve(); }
}

export class Animator {
  constructor() { this.tweens = new Set(); this.time = 0; this.speed = 1; }
  /** Animate numeric properties of `target` towards `to`. Returns the Tween (await tween.promise). */
  tween(target, to, opts) {
    for (const t of this.tweens) if (t.target === target && Object.keys(to).some((k) => k in t.to)) t.stop(); // newest wins
    const tw = new Tween(target, to, opts);
    this.tweens.add(tw);
    return tw;
  }
  update(dt) {
    dt *= this.speed;
    this.time += dt;
    for (const t of this.tweens) if (t.update(dt)) this.tweens.delete(t);
  }
  clear() { for (const t of this.tweens) t.stop(); this.tweens.clear(); }
  get active() { return this.tweens.size; }
}

/** Frame-rate independent smoothing towards a target (exponential decay). */
export function damp(current, target, lambda, dt) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/** Shortest-path angle interpolation (radians). */
export function dampAngle(current, target, lambda, dt) {
  let d = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return current + d * (1 - Math.exp(-lambda * dt));
}

/**
 * Procedural clips: functions of time returning offsets to apply to an avatar.
 * They need no animation files, so they work with any simple model.
 */
export const Clips = {
  idle: (t) => ({ bodyY: Math.sin(t * 2) * 0.03, armSwing: Math.sin(t * 2) * 0.05, tilt: 0 }),
  walk: (t) => ({ bodyY: Math.abs(Math.sin(t * 9)) * 0.09, armSwing: Math.sin(t * 9) * 0.6, tilt: 0.08 }),
  wave: (t) => ({ bodyY: 0, armSwing: 0, waveArm: 2.4 + Math.sin(t * 14) * 0.5, tilt: 0 }),
  jump: (t) => ({ bodyY: Math.max(0, Math.sin(Math.min(t, 0.6) / 0.6 * Math.PI)) * 0.8, armSwing: 0.9, tilt: 0 }),
};

/** True when the user asked the system to reduce motion. */
export function prefersReducedMotion() {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}
