/**
 * Token bucket: allows short bursts but caps the sustained message rate.
 * capacity = burst size, refillPerSecond = sustained rate.
 */
export class TokenBucket {
  constructor(capacity, refillPerSecond, now = Date.now) {
    this.capacity = capacity;
    this.refill = refillPerSecond;
    this.tokens = capacity;
    this.now = now;
    this.last = now();
  }
  take(cost = 1) {
    const t = this.now();
    this.tokens = Math.min(this.capacity, this.tokens + ((t - this.last) / 1000) * this.refill);
    this.last = t;
    if (this.tokens < cost) return false;
    this.tokens -= cost;
    return true;
  }
}
