export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Frame-rate independent exponential approach. */
export const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
export const wrapAngle = (a) => {
  a = (a + Math.PI) % (Math.PI * 2);
  return a < 0 ? a + Math.PI : a - Math.PI;
};

/** Critically damped spring (exact solution, so the path does not depend on frame rate). */
export class Spring {
  constructor(v = 0) { this.x = v; this.v = 0; }
  snap(v) { this.x = v; this.v = 0; }
  step(goal, omega, dt) {
    const j0 = this.x - goal, j1 = this.v + j0 * omega, e = Math.exp(-omega * dt);
    this.x = (j0 + j1 * dt) * e + goal;
    this.v = (this.v - j1 * omega * dt) * e;
    return this.x;
  }
}

/** Small seeded generator for scenery only, so the park looks the same on every load. */
export function scenery(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const FONT = '"Avenir Next Condensed","Bahnschrift","Roboto Condensed","Arial Narrow","Helvetica Neue",Arial,sans-serif';

export const storage = {
  get(k, d) { try { return localStorage.getItem('nightduel.' + k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('nightduel.' + k, v); } catch { /* private mode */ } },
};
