import { STEP, FENCE_HEIGHT, fenceDistance, fieldAngle } from './constants.js';

const G = 32.17, DRAG = 0.00182, LIFT = 0.00098, RADIUS = 0.12, MAX_T = 14, BACKSTOP_Z = 55;
const FAIR = Math.PI / 4;

/**
 * Full unhindered trajectory of a batted ball, sampled every STEP. Knowing the future lets fielders and
 * runners choose sensibly, while playback stays exactly what was planned.
 * Indices (-1 = never): first ground touch, wallIdx, homeRunIdx/groundRuleIdx fence cleared, fairIdx decision.
 */
export function simulateFlight(p0, v0, launchDeg) {
  let { x, y, z } = p0, { x: vx, y: vy, z: vz } = v0;
  const lift = launchDeg > 5 ? LIFT * Math.min(1, (launchDeg - 5) / 12) : 0;
  const xs = [x], ys = [y], zs = [z];
  const r = { xs, ys, zs, bounces: new Set(), wallIdx: -1, first: -1, homeRunIdx: -1, groundRuleIdx: -1, fairIdx: -1, fair: false, distance: 0 };
  const decide = (i, fair) => { if (r.fairIdx < 0) { r.fairIdx = i; r.fair = fair; } };
  const isFair = () => isFairSpot(x, z);
  let rolling = false, gone = false;

  for (let i = 1; i <= MAX_T / STEP; i++) {
    const rad0 = Math.hypot(x, z);
    if (rolling) {
      const s = Math.hypot(vx, vz);
      const n = Math.max(0, s - (9 + s * 0.22) * STEP);
      if (n < 0.5) { decide(i - 1, isFair()); break; }
      vx *= n / s; vz *= n / s;
    } else {
      const s = Math.hypot(vx, vy, vz), h = Math.hypot(vx, vz) || 1e-6, L = r.first < 0 ? lift * s : 0;
      const ax = -DRAG * s * vx - L * vy * (vx / h), az = -DRAG * s * vz - L * vy * (vz / h);
      const ay = -G - DRAG * s * vy + L * h;
      vx += ax * STEP; vy += ay * STEP; vz += az * STEP;
    }
    x += vx * STEP; z += vz * STEP;
    if (!rolling) y += vy * STEP;

    const rad = Math.hypot(x, z);
    if (!gone && isFair()) {
      const fence = fenceDistance(fieldAngle(x, z));
      if (rad >= fence - 0.4 && rad0 < fence + 5) {
        if (y > FENCE_HEIGHT) {
          gone = true;
          if (r.first < 0) { r.homeRunIdx = i; decide(i, true); } else r.groundRuleIdx = i;
        } else {
          const nx = x / rad, nz = z / rad, vn = vx * nx + vz * nz;
          if (vn > 0) { vx = (vx - 1.4 * vn * nx) * 0.8; vz = (vz - 1.4 * vn * nz) * 0.8; }
          x = nx * (fence - 0.4); z = nz * (fence - 0.4);
          if (r.wallIdx < 0) { r.wallIdx = i; decide(i, true); }
        }
      }
    }
    if (z > BACKSTOP_Z && vz > 0) { z = BACKSTOP_Z; vz *= -0.25; vx *= 0.6; }
    if (!rolling && y <= RADIUS) {
      y = RADIUS;
      if (r.first < 0) { r.first = i; r.distance = Math.hypot(x, z); if (rad >= 90) decide(i, isFair()); }
      r.bounces.add(i);
      vx *= 0.8; vz *= 0.8; vy = Math.abs(vy) * 0.36;
      if (vy < 2.5) { rolling = true; vy = 0; }
    }
    if (r.first >= 0 && rad >= 90) decide(i, isFair());
    xs.push(x); ys.push(y); zs.push(z);
    if (gone && y <= RADIUS) break;
  }
  if (r.first < 0) { r.first = xs.length - 1; r.distance = Math.hypot(x, z); }
  decide(xs.length - 1, isFair());
  return r;
}
export const isFairSpot = (x, z) => z <= 0 && Math.abs(fieldAngle(x, z)) <= FAIR;
