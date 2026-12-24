// Pose vocabulary. A pose is a flat vector describing a right-handed player standing at the origin,
// facing -z, x to his right, in feet. Left-handers are mirrored when the figure is solved.
import { clamp, smooth } from './util.js';

export const I = {
  px: 0, py: 1, pz: 2,          // pelvis
  hy: 3, cy: 4,                 // pelvis yaw, chest yaw (+ turns to his right)
  lf: 5, ls: 6,                 // lean forward, lean right
  ny: 7, np: 8,                 // head yaw, head pitch (+ looks down)
  rhx: 9, rhy: 10, rhz: 11, lhx: 12, lhy: 13, lhz: 14,
  rfx: 15, rfy: 16, rfz: 17, lfx: 18, lfy: 19, lfz: 20,
  rft: 21, lft: 22,             // heel lift
  ba: 23, be: 24,               // bat azimuth (0 = forward, + = right) and elevation
  eo: 25,                       // elbows out
};
export const N = 26;

const DEF = [0, 3.12, 0, 0, 0, 0.03, 0, 0, 0, 0.98, 2.95, -0.12, -0.98, 2.95, -0.12, 0.4, 0, 0, -0.4, 0, 0, 0, 0, 2.4, 1, 0.3];
export function pose(o = {}, base = DEF) {
  const v = Float32Array.from(base);
  for (const k in o) {
    const a = o[k];
    if (k === 'p') { v[0] = a[0]; v[1] = a[1]; v[2] = a[2]; }
    else if (k === 'rh') v.set(a, 9);
    else if (k === 'lh') v.set(a, 12);
    else if (k === 'rf') v.set(a, 15);
    else if (k === 'fl') v.set(a, 18);
    else v[I[k]] = a;
  }
  return v;
}

/** Keyframed clip with monotone-ish cubic interpolation; sampling writes into `out`. */
class Clip {
  constructor(keys) { this.t = keys.map((k) => k[0]); this.k = keys.map((k) => k[1]); this.end = this.t[this.t.length - 1]; }
  sample(t, out) {
    const T = this.t, n = T.length;
    if (t <= T[0]) { out.set(this.k[0]); return; }
    if (t >= T[n - 1]) { out.set(this.k[n - 1]); return; }
    let i = 0;
    while (t > T[i + 1]) i++;
    const a = this.k[i], b = this.k[i + 1], p = i > 0 ? this.k[i - 1] : a, q = i < n - 2 ? this.k[i + 2] : b;
    const h = T[i + 1] - T[i], hp = i > 0 ? T[i] - T[i - 1] : h, hq = i < n - 2 ? T[i + 2] - T[i + 1] : h;
    const u = (t - T[i]) / h, u2 = u * u, u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    for (let j = 0; j < N; j++) {
      const d = (b[j] - a[j]) / h, d0 = i > 0 ? (a[j] - p[j]) / hp : 0, d1 = i < n - 2 ? (q[j] - b[j]) / hq : 0;
      // zero slope at turning points prevents overshoot
      const m0 = d0 * d > 0 ? (2 * d0 * d) / (d0 + d) : 0, m1 = d1 * d > 0 ? (2 * d1 * d) / (d1 + d) : 0;
      out[j] = h00 * a[j] + h10 * h * m0 + h01 * b[j] + h11 * h * m1;
    }
  }
}

// ---- standing poses
const relaxed = pose({ py: 3.1, rh: [1.0, 2.95, -0.2], lh: [-1.0, 2.95, -0.2] });
const fielder = pose({ p: [0, 2.55, 0.35], lf: 0.62, np: -0.1, rh: [0.62, 2.0, -1.15], lh: [-0.62, 1.95, -1.2], rf: [1.05, 0, 0], fl: [-1.05, 0, 0], eo: 0.6 });
const outfielder = pose({ p: [0, 2.8, 0.2], lf: 0.42, rh: [0.55, 2.55, -0.85], lh: [-0.55, 2.5, -0.9], rf: [0.85, 0, 0.1], fl: [-0.85, 0, -0.1], eo: 0.6 });
const squat = pose({ p: [0, 1.3, 0.35], lf: 0.3, rh: [0.75, 1.55, 0.25], lh: [-0.1, 2.35, -1.75], rf: [1.05, 0, -0.1], fl: [-1.05, 0, -0.1], rft: 0.28, lft: 0.28, eo: 0.5 });
const setPos = pose({ p: [0, 3.08, 0], hy: 0.25, cy: 0.35, ny: 0, rh: [0.1, 3.75, -0.92], lh: [-0.14, 3.8, -1.0], rf: [0.42, 0, 0.1], fl: [-0.4, 0, -0.05], eo: 0.7 });
const runnerLead = pose({ p: [0, 2.6, 0.15], lf: 0.5, rh: [0.75, 2.3, -0.85], lh: [-0.75, 2.3, -0.85], rf: [1.1, 0, 0], fl: [-1.1, 0, 0], eo: 0.5, np: -0.15 });
const stance = pose({ p: [0.12, 2.72, 0.05], hy: -0.08, cy: 0.18, lf: 0.26, ny: -1.18, np: 0.05, lh: [0.72, 4.35, -0.72], rf: [1.2, 0, 0], fl: [-1.2, 0, -0.02], ba: 2.45, be: 0.98, eo: 0.75 });

// ---- pitcher's delivery, release at 1.0
const delivery = new Clip([
  [0, setPos],
  [0.22, pose({ p: [0.12, 3.08, 0.12], hy: 0.8, cy: 0.9, ny: 0.05, rh: [0.35, 4.0, -0.85], lh: [0.15, 4.05, -0.95], fl: [-0.25, 0.5, -0.4], eo: 0.8 }, setPos)],
  [0.46, pose({ p: [0.15, 3.08, 0.15], hy: 1.5, cy: 1.62, ny: 0.12, lf: 0.04, rh: [0.75, 4.05, -0.35], lh: [0.6, 4.1, -0.5], fl: [0.35, 1.75, -0.75], rf: [0.25, 0, 0.1], eo: 0.8, lft: -0.15 }, setPos)],
  [0.70, pose({ p: [0.05, 2.7, -1.35], hy: 1.35, cy: 1.72, ny: 0.1, rh: [0.75, 3.1, 0.35], lh: [0.05, 4.15, -2.95], fl: [-0.1, 0.75, -3.05], rf: [0.15, 0, 0.1], rft: 0.1, eo: 0.6 }, setPos)],
  [0.86, pose({ p: [-0.02, 2.4, -2.75], hy: 0.75, cy: 1.35, ny: 0.05, lf: 0.02, rh: [1.0, 5.0, -1.55], lh: [-0.5, 4.2, -4.3], fl: [-0.2, 0.02, -5.0], rf: [0.2, 0.05, 0], rft: 0.45, eo: 0.8 }, setPos)],
  [0.94, pose({ p: [-0.05, 2.38, -3.3], hy: 0.1, cy: 0.5, lf: 0.2, rh: [1.65, 5.35, -2.9], lh: [-0.95, 3.7, -4.35], fl: [-0.2, 0, -5.0], rf: [0.25, 0.15, -0.1], rft: 0.7, eo: 0.9 }, setPos)],
  [1.0, pose({ p: [-0.08, 2.4, -3.65], hy: -0.1, cy: -0.12, lf: 0.45, ls: -0.12, np: 0, rh: [1.35, 5.35, -5.35], lh: [-0.95, 3.35, -4.3], fl: [-0.2, 0, -5.0], rf: [0.32, 0.25, -0.35], rft: 0.8, eo: 0.9 }, setPos)],
  [1.12, pose({ p: [-0.1, 2.42, -3.95], hy: -0.3, cy: -0.75, lf: 0.85, np: -0.35, rh: [-0.2, 2.9, -5.95], lh: [-1.1, 3.1, -4.1], fl: [-0.2, 0, -5.0], rf: [0.75, 0.9, -1.4], rft: 0.8, eo: 0.8 }, setPos)],
  [1.34, pose({ p: [-0.05, 2.45, -4.25], hy: -0.35, cy: -0.95, lf: 0.98, np: -0.5, rh: [-0.95, 1.7, -4.9], lh: [-1.0, 2.8, -3.9], fl: [-0.2, 0, -5.0], rf: [1.0, 1.15, -3.2], rft: 0.7, eo: 0.6 }, setPos)],
  [1.75, pose({ p: [0.2, 2.65, -4.6], hy: 0, cy: -0.1, lf: 0.55, np: -0.15, rh: [0.75, 2.4, -5.5], lh: [-0.5, 2.7, -5.6], fl: [-0.75, 0, -5.0], rf: [1.05, 0, -4.7], eo: 0.6 }, setPos)],
]);

// Weight back, hands back, front foot off the ground: the batter gathers as the pitch comes in. Then the foot goes down with the hands still back.
const load = pose({ p: [0.42, 2.7, 0.06], hy: 0.22, cy: 0.42, ls: 0.05, lh: [0.98, 4.45, -0.52], fl: [-0.62, 0.78, -0.16], lft: 0.22, ba: 2.65, be: 1.12 }, stance);
const plant = pose({ p: [0.24, 2.66, 0.04], hy: -0.22, cy: 0.38, ls: 0.06, lh: [1.0, 4.42, -0.5], fl: [-1.6, 0, -0.1], rft: 0.06, ba: 2.62, be: 1.02 }, stance);

// ---- swing, contact at 0.15 (barrel is corrected onto the ball by aimSwing). Hips fire first, then chest, then hands; the front leg firms up under the hit
const swing = new Clip([
  [0, plant],
  [0.045, pose({ p: [0.12, 2.68, 0], hy: -0.75, cy: 0.12, ls: 0.08, lh: [0.94, 3.96, -1.02], ba: 2.25, be: 0.66, rft: 0.2, ny: -1.02, np: 0.12 }, plant)],
  [0.1, pose({ p: [-0.06, 2.76, -0.06], hy: -1.18, cy: -0.46, lf: 0.2, ls: 0.13, lh: [0.38, 3.66, -1.25], ba: 1.32, be: 0.08, rft: 0.42, ny: -0.72, np: 0.32 }, plant)],
  [0.15, pose({ p: [-0.16, 2.9, -0.1], hy: -1.38, cy: -1.0, lf: 0.16, ls: 0.17, lh: [-0.1, 3.2, -1.2], ba: 0, be: -0.25, rft: 0.56, ny: -0.42, np: 0.46 }, plant)],
  [0.21, pose({ p: [-0.21, 2.97, -0.1], hy: -1.5, cy: -1.52, lf: 0.04, ls: 0.15, lh: [-1.02, 3.72, -1.25], ba: -1.5, be: 0.12, rft: 0.66, rf: [1.12, 0, -0.02], ny: -0.72, np: 0.22 }, plant)],
  [0.33, pose({ p: [-0.24, 3.01, -0.08], hy: -1.56, cy: -2.02, lf: -0.06, ls: 0.12, lh: [-1.22, 4.72, -0.12], ba: -3.3, be: 0.3, rft: 0.74, rf: [1.04, 0, -0.05], ny: -1.15, np: 0 }, plant)],
  [0.6, pose({ p: [-0.24, 3.03, -0.06], hy: -1.52, cy: -2.0, lf: -0.04, ls: 0.1, lh: [-1.02, 4.95, 0.22], ba: -3.95, be: -0.3, rft: 0.74, rf: [1.0, 0, -0.05], ny: -1.25, np: 0 }, plant)],
]);

// ---- throw, ball leaves the hand at 0.3
const thrower = new Clip([
  [0, pose({ p: [0, 2.85, 0], hy: 0.5, cy: 0.7, rh: [0.45, 3.9, -0.55], lh: [0.1, 3.95, -0.75], fl: [-0.3, 0, -0.4], eo: 0.8 })],
  [0.14, pose({ p: [0.05, 2.75, -0.2], hy: 1.1, cy: 1.45, ny: 0.1, rh: [0.75, 4.5, 1.0], lh: [-0.3, 4.5, -1.75], fl: [-0.25, 0.3, -1.5], rf: [0.3, 0, 0.3], eo: 0.8 })],
  [0.24, pose({ p: [0, 2.6, -0.8], hy: 0.4, cy: 0.7, lf: 0.12, rh: [1.5, 5.3, -0.4], lh: [-0.8, 4.0, -1.8], fl: [-0.3, 0, -2.1], rf: [0.35, 0.05, 0.3], rft: 0.4, eo: 0.9 })],
  [0.3, pose({ p: [0, 2.6, -1.1], hy: 0, cy: 0, lf: 0.3, rh: [1.1, 5.5, -2.3], lh: [-0.95, 3.6, -1.6], fl: [-0.3, 0, -2.1], rf: [0.4, 0.15, 0.1], rft: 0.6, eo: 0.9 })],
  [0.42, pose({ p: [0, 2.65, -1.3], hy: -0.3, cy: -0.75, lf: 0.6, np: -0.3, rh: [-0.35, 3.0, -2.6], lh: [-1.0, 3.2, -1.4], fl: [-0.3, 0, -2.1], rf: [0.6, 0.5, -0.5], rft: 0.7, eo: 0.7 })],
  [0.8, pose({ p: [0, 2.95, -0.6], lf: 0.2, rh: [0.7, 2.8, -1.1], lh: [-0.8, 2.9, -1.1], fl: [-0.45, 0, -1.1], rf: [0.5, 0, -0.3] })],
]);
const scoop = pose({ p: [0, 1.95, 0.5], lf: 1.0, np: -0.1, rh: [0.35, 0.75, -1.55], lh: [-0.1, 0.35, -1.75], rf: [1.15, 0, 0.1], fl: [-1.15, 0, -0.35], eo: 0.7 });
const reach = pose({ p: [0, 3.0, 0], lf: 0.05, cy: 0.15, rh: [0.35, 4.4, -1.1], lh: [-0.3, 4.7, -1.65], rf: [0.65, 0, 0.35], fl: [-0.6, 0, -0.35], eo: 0.6 });

const breath = (v, t, a) => { v[1] += Math.sin(t * 1.9) * 0.018 * a; v[13] += Math.sin(t * 1.9 - 0.4) * 0.03 * a; v[10] += Math.sin(t * 1.9 - 0.4) * 0.03 * a; };

/** Base pose for an action. t = seconds in the action, clock = continuous time, seed varies players. */
export function actionPose(out, role, action, t, clock, seed) {
  const c = clock + seed * 7;
  switch (action) {
    case 'windup': delivery.sample(t, out); return;
    case 'swing': swing.sample(t, out); return;
    case 'throw': thrower.sample(t, out); return;
    case 'field': out.set(scoop); return;
    case 'catch': out.set(role === 'C' ? squat : reach); return;
    case 'celebrate': {
      out.set(relaxed);
      const j = Math.abs(Math.sin(c * 5.2));
      out[1] += j * 0.7; out[16] = out[19] = Math.max(0, j * 0.75 - 0.06);
      out[9] = 0.95; out[10] = 6.3 + j * 0.5; out[11] = -0.35;
      out[12] = -0.95; out[13] = 6.3 + j * 0.4; out[14] = -0.35; out[25] = 0.8;
      return;
    }
  }
  if (role === 'batter') {
    out.set(stance);
    const calm = action === 'idle' ? 1 : 0.45;
    out[I.ba] += Math.sin(c * 3.1) * 0.16 * calm; out[I.be] += Math.cos(c * 3.1) * 0.09 * calm;
    out[0] += Math.sin(c * 1.55) * 0.07 * calm; out[13] += Math.sin(c * 3.1) * 0.05 * calm;
    if (action === 'idle') { out[1] += 0.18; out[I.be] += 0.1; }
    return;
  }
  if (role === 'P') { out.set(setPos); breath(out, c, 1); return; }
  if (role === 'C') { out.set(squat); breath(out, c, 0.6); return; }
  if (role === 'runner') { out.set(action === 'ready' ? runnerLead : relaxed); breath(out, c, 1); return; }
  if (action === 'ready') {
    out.set(role === 'LF' || role === 'CF' || role === 'RF' ? outfielder : fielder);
    out[0] += Math.sin(c * 1.7) * 0.1; breath(out, c, 1);
  } else {
    out.set(relaxed); breath(out, c, 1.4); out[0] += Math.sin(c * 0.8) * 0.06; out[I.ny] = Math.sin(c * 0.37) * 0.4;
  }
}

/** k: how far into the pitch he is gathered. down: 0 = front foot in the air, 1 = stride landed and ready to fire. */
export function loadPose(out, k, down) { for (let j = 0; j < N; j++) out[j] += (load[j] + (plant[j] - load[j]) * down - out[j]) * k; }

/** Body language of the swing. err in seconds (negative = early); jam 0..1 = how badly the bat was stung. */
export function swingMood(out, t, err, jam) {
  const w = smooth(0.07, 0.22, t), off = clamp((Math.abs(err) - 0.03) / 0.06, 0, 1) * w;
  if (err < 0) { // early: out on the front foot, reaching, back foot dragged through
    out[0] -= 0.75 * off; out[1] -= 0.28 * off; out[I.ls] -= 0.42 * off; out[I.lf] += 0.22 * off;
    out[15] -= 1.05 * off; out[16] += 0.12 * off; out[I.rft] += 0.35 * off; out[I.cy] -= 0.35 * off; out[I.be] -= 0.35 * off;
  } else { // late: stuck on the back foot, falling away with the barrel dragging
    out[0] += 0.5 * off; out[1] -= 0.1 * off; out[I.ls] += 0.34 * off; out[I.lf] -= 0.16 * off;
    out[I.cy] += 0.75 * off; out[I.ba] += 0.95 * off; out[I.be] -= 0.25 * off; out[19] += 0.28 * off;
  }
  const on = (1 - clamp((Math.abs(err) - 0.02) / 0.02, 0, 1)) * (1 - jam) * smooth(0.16, 0.34, t);
  out[I.cy] -= 0.3 * on; out[1] += 0.12 * on; out[13] += 0.3 * on; out[I.np] -= 0.22 * on; // tall, full finish, watching it go
  if (jam > 0 && t > 0.15) { const s = Math.sin(t * 95) * jam * Math.exp(-(t - 0.15) * 7); out[I.ba] += s * 0.28; out[13] += s * 0.12; out[I.be] += s * 0.12; }
}

/** Moves the bat so the barrel passes through the ball point (local coordinates) at t = 0.15. */
const contactRef = swing.k[3];
export const BARREL = 2.25;
export function aimSwing(out, t, bx, by, bz) {
  const w = t < 0.15 ? smooth(0.03, 0.15, t) : 1 - smooth(0.15, 0.27, t);
  if (w <= 0) return;
  const gy = clamp(by + 0.6, 2.45, 4.1);
  const e = Math.asin(clamp((by - gy) / BARREL, -0.9, 0.9));
  const flat = Math.cos(e) * BARREL, gx = clamp(bx, -0.9, 0.9) * 0.6;
  const az = Math.asin(clamp((bx - gx) / flat, -0.9, 0.9));
  const gz = Math.min(-0.55, bz + Math.cos(az) * flat);
  out[12] += (gx - contactRef[12]) * w; out[13] += (gy - contactRef[13]) * w; out[14] += (gz - contactRef[14]) * w;
  out[I.ba] += (az - contactRef[I.ba]) * w; out[I.be] += (e - contactRef[I.be]) * w;
  const reachOver = clamp(-gz - 1.15, -0.3, 0.9);
  out[I.lf] += reachOver * 0.32 * w; out[2] -= reachOver * 0.12 * w;
  out[1] += clamp((by - 2.7) * 0.16, -0.25, 0.2) * w;
}

/** Overlay of the run cycle. phase in radians, w = 0..1 weight, speed in ft/s. upper = apply to arms as well. */
export function runLayer(out, phase, speed, w, upper) {
  if (w <= 0) return;
  const k = 1 - w, amp = clamp(speed * 0.085, 0.35, 1.75), lift = clamp(speed * 0.06, 0.25, 1.35);
  const s = Math.sin(phase), c = Math.cos(phase), lean = clamp(speed * 0.012, 0, 0.3);
  const set = (i, v) => { out[i] = out[i] * k + v * w; };
  set(0, 0); set(1, 2.86 + Math.abs(c) * 0.16); set(2, 0);
  set(3, -s * 0.22);
  // foot: swings forward in the air, travels back on the ground
  set(15, 0.24); set(16, Math.max(0, c) * lift); set(17, -s * amp + 0.15 + Math.max(0, c) * 0.35); set(21, clamp(0.75 * smooth(-0.2, 1, -s) + Math.max(0, c) * 0.35, 0, 1));
  set(18, -0.24); set(19, Math.max(0, -c) * lift); set(20, s * amp + 0.15 + Math.max(0, -c) * 0.35); set(22, clamp(0.75 * smooth(-0.2, 1, s) + Math.max(0, -c) * 0.35, 0, 1));
  set(5, 0.06 + lean); set(6, 0);
  if (!upper) return;
  const a = clamp(speed * 0.05, 0.3, 0.95);
  set(4, s * 0.3); set(7, 0); set(8, 0);
  // arms counter the legs
  set(9, 0.7 - Math.max(0, -s) * 0.4 * a); set(10, 3.85 - s * 0.62 * a); set(11, -0.5 + s * 1.1 * a);
  set(12, -0.7 + Math.max(0, s) * 0.4 * a); set(13, 3.85 + s * 0.62 * a); set(14, -0.5 - s * 1.1 * a);
  set(25, 0.12);
}
