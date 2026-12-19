/**
 * A single phase timer that can be paused and resumed where it stopped.
 */
export class PhaseTimer {
  constructor(onError = (e) => console.error(e)) {
    this.handle = null;
    this.fn = null;
    this.duration = 0;   // ms, as originally requested
    this.endsAt = 0;     // epoch ms, 0 when idle or paused
    this.remaining = 0;  // ms left while paused
    this.paused = false;
    this.onError = onError;
  }
  start(ms, fn) {
    this.clear();
    if (!(ms > 0) || typeof fn !== "function") return;
    this.fn = fn;
    this.duration = ms;
    if (this.paused) { this.remaining = ms; return; }
    this._arm(ms);
  }
  _arm(ms) {
    this.endsAt = Date.now() + ms;
    this.handle = setTimeout(() => {
      const fn = this.fn;
      this.handle = null; this.fn = null; this.endsAt = 0; this.duration = 0;
      try { fn(); } catch (e) { this.onError(e); }
    }, ms);
  }
  clear() {
    clearTimeout(this.handle);
    this.handle = null; this.fn = null; this.endsAt = 0; this.remaining = 0; this.duration = 0;
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    if (this.handle) {
      this.remaining = Math.max(0, this.endsAt - Date.now());
      clearTimeout(this.handle);
      this.handle = null; this.endsAt = 0;
    }
  }
  resume() {
    if (!this.paused) return;
    this.paused = false;
    if (this.fn) { const ms = Math.max(1, this.remaining); this.remaining = 0; this._arm(ms); }
  }
  get active() { return !!this.fn; }
  /** Public description sent to clients. */
  describe() {
    if (!this.fn) return null;
    return { endsAt: this.endsAt, duration: this.duration, paused: this.paused, remaining: this.paused ? this.remaining : Math.max(0, this.endsAt - Date.now()) };
  }
}
