import { BASES, PATH_POINTS, RUBBER_Z } from './constants.js';

export const FIELD_SPOTS = {
  P: { x: 0, z: RUBBER_Z }, C: { x: 0, z: 5 },
  '1B': { x: 58, z: -92 }, '2B': { x: 37, z: -140 }, '3B': { x: -60, z: -92 }, SS: { x: -37, z: -140 },
  LF: { x: -134, z: -256 }, CF: { x: 0, z: -312 }, RF: { x: 134, z: -256 },
};
export const MAX_ACTOR_SPEED = 31;
export const DUGOUT = { away: { x: -62, z: 8 }, home: { x: 62, z: 8 } };

export const boxSpot = (hand) => ({ x: hand === 'R' ? -3.1 : 3.1, z: 0 });
export const runSpeed = (speed) => 23.8 + speed * 0.062;

export function createActor(player, role, team, x, z) {
  return {
    id: player.id, role, team, x, z, facing: role === 'C' || role === 'batter' || role === 'runner' ? 0 : Math.PI,
    action: 'idle', actionT: 0, hand: player.hand ?? 'R', number: player.number, v: 0, player,
    route: [], leaving: false,
  };
}
export function setAction(a, action, restart = false) {
  if (restart || a.action !== action) { a.action = action; a.actionT = 0; }
}

export function faceToward(a, x, z, dt, rate = 13) {
  const dx = x - a.x, dz = z - a.z;
  if (dx * dx + dz * dz < 0.01) return;
  let d = Math.atan2(dx, -dz) - a.facing;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  a.facing += Math.max(-rate * dt, Math.min(rate * dt, d));
}

/** Moves toward a point with bounded acceleration and speed. soft eases into the stop. Returns true on arrival. */
export function moveToward(a, x, z, max, dt, { soft = false, accel = 34 } = {}) {
  const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz);
  if (d < 0.05) { a.v = 0; return true; }
  const want = soft ? Math.min(max, 2 + Math.sqrt(2 * 30 * d)) : max;
  a.v = a.v < want ? Math.min(want, a.v + accel * dt) : Math.max(want, a.v - 60 * dt);
  const step = Math.min(d, a.v * dt);
  a.x += (dx / d) * step; a.z += (dz / d) * step;
  faceToward(a, x, z, dt);
  if (d - step < 0.05) { a.v = 0; return true; }
  return false;
}
/** Time to cover a distance under the same motion model. */
export function travelTime(d, max, v0 = 0, accel = 34) {
  if (d <= 0) return 0;
  const dAcc = (max * max - v0 * v0) / (2 * accel);
  if (d <= dAcc) return (-v0 + Math.sqrt(v0 * v0 + 2 * accel * d)) / accel;
  return (max - v0) / accel + (d - dAcc) / max;
}
/** Standing spot of a runner holding a base (1..3): a short lead toward the next one. */
export function leadSpot(base, lead = 11) {
  const a = BASES[base - 1], b = PATH_POINTS[base + 1], d = Math.hypot(b.x - a.x, b.z - a.z);
  return { x: a.x + ((b.x - a.x) / d) * lead, z: a.z + ((b.z - a.z) / d) * lead };
}
