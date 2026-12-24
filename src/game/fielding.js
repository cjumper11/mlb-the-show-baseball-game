import { BASES, PATH_POINTS, STEP } from './constants.js';
import { isFairSpot } from './flight.js';
import { travelTime } from './actors.js';

export const INFIELD = ['P', 'C', '1B', '2B', '3B', 'SS'];
export const isInfielder = (role) => INFIELD.includes(role);
export const fieldSpeed = (role) => (role.endsWith('F') ? 24.5 : 22);
const REACT = { P: 0.55, C: 0.8, '1B': 0.45, '2B': 0.42, '3B': 0.42, SS: 0.42, LF: 0.95, CF: 0.85, RF: 0.95 };
export const reaction = (role) => REACT[role];
export const RELEASE_TIME = 0.3; // throw animation before the ball leaves the hand
const CARRY_LIMIT = 240; // beyond this a throw goes through the cutoff
export const throwSpeed = (role) => (role.endsWith('F') ? 114 : 116);
export const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const throwTime = (from, to, role) => gap(from, to) / throwSpeed(role);
export const needsRelay = (from, to) => gap(from, to) > CARRY_LIMIT;

// Foul balls are playable near the lines and in front of the backstop, not in the seats.
const playableFoul = (x, z) => (Math.abs(x) + z) / Math.SQRT2 < 42 && z < 48 && Math.hypot(x, z) < 322;

/** Earliest point each fielder can glove the ball; the quickest one becomes the chaser. */
export function planChase(flight, fielders) {
  const { xs, ys, zs, first } = flight;
  const cleared = [flight.homeRunIdx, flight.groundRuleIdx].filter((i) => i >= 0);
  const end = Math.min(xs.length - 1, ...cleared.map((i) => i - 1));
  let best = null;
  for (const role in fielders) {
    const f = fielders[role], reach = isInfielder(role) ? 2.5 : 2.2;
    let pick = null;
    for (let i = 12; i <= end; i += 2) {
      if (ys[i] > 7.5) continue;
      const inAir = i < first;
      if (!isFairSpot(xs[i], zs[i])) {
        if (inAir ? !playableFoul(xs[i], zs[i]) : !flight.fair || flight.fairIdx > i) continue;
      }
      if (!flight.fair && !inAir && flight.fairIdx <= i) break;
      const react = role === 'P' && inAir && ys[i] > 3 && i > 200 ? 1.3 : REACT[role]; // pitchers give way on pop-ups
      const d = Math.hypot(xs[i] - f.x, zs[i] - f.z) - (inAir || isInfielder(role) ? reach : 1);
      if (react + travelTime(d, fieldSpeed(role)) <= i * STEP) { pick = { t: i * STEP, idx: i, caught: inAir }; break; }
    }
    if (!pick && flight.fair && !cleared.length) {
      const d = Math.hypot(xs[end] - f.x, zs[end] - f.z);
      pick = { t: Math.max(end * STEP, REACT[role] + travelTime(d, fieldSpeed(role))), idx: end, caught: false };
    }
    if (!pick && flight.groundRuleIdx >= 0) { // about to hop the fence: chase it, but never get there
      pick = { t: end * STEP + 2 + Math.hypot(xs[end] - f.x, zs[end] - f.z) / 100, idx: end, caught: false, unreachable: true };
    }
    if (pick && (!best || pick.t < best.t)) best = { ...pick, role, x: xs[pick.idx], y: ys[pick.idx], z: zs[pick.idx] };
  }
  return best;
}

/** Who covers each bag (index 1..4) and who lines up as cutoff man. */
export function assignCoverage(chaserRole, ballX, pickup) {
  const used = new Set([chaserRole]);
  const take = (...prefs) => { const r = prefs.find((p) => !used.has(p)); if (r) used.add(r); return r; };
  const cover = [];
  cover[4] = take('C', 'P', '1B');
  cover[1] = take('1B', 'P', '2B');
  cover[2] = ballX > 0 ? take('SS', '2B') : take('2B', 'SS');
  cover[3] = take('3B', 'SS', 'P', '2B');
  const cutoff = take('SS', '2B');
  const deep = gap(pickup, BASES.home) > 215;
  // Cutoff man stands on the line from the pickup to second base, or to the plate on shallower balls.
  const spot = deep ? { x: pickup.x * 0.55, z: BASES.second.z + (pickup.z - BASES.second.z) * 0.45 } : null;
  const backup = pickup && deep ? ['CF', chaserRole === 'CF' ? (ballX > 0 ? 'RF' : 'LF') : null].find((r) => r && r !== chaserRole) : null;
  return { cover, cutoff: spot ? cutoff : null, cutoffSpot: spot, backup };
}
/** Fielder's standing point at a bag: just inside it, out of the runner's lane. */
export function bagSpot(k) {
  const b = PATH_POINTS[k];
  if (k === 4) return { x: -1, z: -2 };
  return { x: b.x * 0.985, z: b.z + (k === 2 ? 2 : -1.2) };
}
