import { BASE_LENGTH, PATH_POINTS } from './constants.js';
import { leadSpot, moveToward, runSpeed, setAction, travelTime } from './actors.js';
import { isInfielder, needsRelay, throwTime } from './fielding.js';

const TOUCH = 1.5;

export function createRunner(actor, from) {
  return {
    actor, player: actor.player, from, base: from, target: from, speed: runSpeed(actor.player.speed),
    startAt: from === 0 ? 0.3 : 0.1, readUntil: 0, spot: null, out: false, scored: false, overrun: null,
  };
}
export const isLive = (r) => !r.out && !r.scored;
export const inTransit = (r) => isLive(r) && r.base < r.target;

/** Seconds from now (play time t) until the runner touches base k. */
export function runnerEta(r, k, t) {
  const next = PATH_POINTS[r.base + 1], a = r.actor;
  let d = Math.hypot(next.x - a.x, next.z - a.z) + BASE_LENGTH * (k - r.base - 1) - TOUCH;
  const wait = Math.max(0, r.startAt - t, r.readUntil - t);
  if (r.readUntil > t) d -= Math.max(0, READ_OFF - 11);
  return wait + travelTime(d, r.speed, a.v);
}
const READ_OFF = 32; // how far a runner drifts while reading a fly ball
const readSpot = (base) => leadSpot(base, base === 3 ? 0 : READ_OFF);

/** Moves one runner a step. Returns the base just touched, or 0. */
export function stepRunner(r, t, dt) {
  const a = r.actor;
  if (t < r.startAt) return 0;
  if (r.base < r.target) {
    if (t < r.readUntil) { runTo(a, readSpot(r.base), r.speed, dt); return 0; }
    const p = PATH_POINTS[r.base + 1];
    setAction(a, 'run');
    moveToward(a, p.x, p.z, r.speed, dt);
    if (Math.hypot(p.x - a.x, p.z - a.z) > TOUCH) return 0;
    r.base++;
    if (r.base === 1 && r.target === 1) r.overrun = { x: p.x * 1.17, z: p.z * 1.17 };
    return r.base;
  }
  if (r.overrun) {
    if (moveToward(a, r.overrun.x, r.overrun.z, Math.max(6, a.v - 40 * dt), dt)) r.overrun = null;
    return 0;
  }
  const p = r.base === 0 ? a : r.spot ?? PATH_POINTS[r.base];
  runTo(a, p, r.speed, dt);
  return 0;
}
function runTo(a, p, speed, dt) {
  setAction(a, moveToward(a, p.x, p.z, speed, dt, { soft: true }) ? 'ready' : 'run');
}

/** Force: the batter to first, and anyone pushed by an unbroken chain of live runners behind him. */
export function isForced(r, runners) {
  if (!isLive(r) || r.base !== r.from) return false;
  for (let b = r.from - 1; b >= 0; b--) {
    const behind = runners.find((o) => o.from === b);
    if (!behind || behind.out) return false;
  }
  return true;
}

/** Seconds (play time) until a fielded ball could reach base k. */
const ballAt = (pick, k) => {
  const p = PATH_POINTS[k];
  return pick.t + (isInfielder(pick.role) ? 0.7 : 0.95) + throwTime(pick, p, pick.role) + (needsRelay(pick, p) ? 0.5 : 0);
};
const ordered = (runners) => runners.filter(isLive).sort((a, b) => b.from - a.from);

/** Chooses everyone's target at contact. runners: any order; pick: from planChase. */
export function planAdvance({ runners, pick, flight, outs, rng, landing }) {
  let limit = 4;
  const infield = isInfielder(pick.role) && Math.hypot(pick.x, pick.z) < 185;
  for (const r of ordered(runners)) {
    const forced = isForced(r, runners);
    if (pick.caught && outs < 2 && r.from > 0) { // read it, tag up on anything deep
      const deep = Math.hypot(pick.x, pick.z) > 200;
      const tagging = r.from === 3 || (r.from === 2 && deep && pick.x > -60);
      r.spot = tagging ? PATH_POINTS[r.from] : deep ? readSpot(r.from) : leadSpot(r.from, 8);
      continue;
    }
    if (pick.caught) { r.target = Math.min(limit, r.from + 1); continue; }
    if (infield) {
      let go = forced || outs === 2;
      if (!go && r.from === 2) go = pick.x > 12 && limit > 2;
      if (!go && r.from === 3) go = runnerEta(r, 4, 0) + 0.1 + rng.gauss(0.12) < ballAt(pick, 4);
      r.target = go ? Math.min(limit, r.from + 1) : r.from;
      if (!go) r.spot = leadSpot(r.from, 8);
    } else {
      // Hanging flies that might be caught freeze runners until they drop.
      if (r.from > 0 && outs < 2 && landing > 2) r.readUntil = landing;
      let k = Math.min(limit, r.from + 1);
      const margin = (r.from === 0 ? 0.1 : 0) - (outs === 2 && r.from ? 0.15 : 0) + rng.gauss(0.2);
      while (k < limit && runnerEta(r, k + 1, 0) + margin < ballAt(pick, k + 1)) k++;
      r.target = k;
    }
    limit = r.target === 4 ? 4 : r.target - 1;
  }
}

/** Tag-up decisions, made the moment a fly ball is caught. */
export function planTagUps({ runners, pick, t, rng }) {
  let limit = 4;
  const now = { ...pick, t };
  for (const r of ordered(runners)) {
    const onBag = Math.hypot(r.actor.x - PATH_POINTS[r.from].x, r.actor.z - PATH_POINTS[r.from].z) < 2;
    const margin = (r.from === 3 ? 0.0 : 0.3) + rng.gauss(0.15);
    if (onBag && r.from >= 2 && r.from < limit && t + runnerEta(r, r.from + 1, t) + margin < ballAt(now, r.from + 1)) {
      r.target = r.from + 1;
    }
    r.spot = PATH_POINTS[r.from];
    limit = r.target === 4 ? 4 : r.target - 1;
  }
}
