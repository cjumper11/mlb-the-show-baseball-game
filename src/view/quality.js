// Graphics level. Auto starts modest, climbs while frames stay quick and backs off when they do not, and only ever changes between pitches.
import { storage } from './util.js';

// shadows: map size per tower light. most: finest body mesh allowed (0 = close-up). fine: cloth and skin detail.
const LEVEL = {
  high: { shadows: [2048, 2048, 1024], most: 0, fine: 1, detail: 1, crowd: 1 },
  full: { shadows: [2048, 1024], most: 1, fine: 1, detail: 1, crowd: 1 },
  lean: { shadows: [1024], most: 1, fine: 1, detail: 1, crowd: 0.85 },
  lite: { shadows: [], most: 1, fine: 1, detail: 1, crowd: 0.7 }, // the least Auto will show
  low: { shadows: [], most: 1, fine: 0, detail: 0, crowd: 0.5 },
};
/** Auto's ladder: level and the most pixels per CSS pixel. */
export const RUNGS = [['lite', 1], ['lean', 1], ['lean', 1.25], ['lean', 1.5], ['full', 1.5], ['full', 2]];
const FLOOR = 0, SLOW = 0.0205, QUICK = 0.0182, SETTLE = 0.7, CLIMB = 5, TRIAL = 3;

/**
 * Decides when to move along the ladder. Kept free of graphics so it can be reasoned about and tested.
 * step(dt, rest) returns -1, 0 or 1. rest: 0 = play is live, 1 = between pitches, 2 = a break in play.
 */
export function createPace() {
  let avg = 1 / 60, slow = 0, quick = 0, wait = SETTLE, trial = null, first = 0, downs = 0, locked = false;
  const moved = (dir) => { trial = { dir, was: avg, t: 0 }; slow = quick = 0; wait = SETTLE; };
  return {
    get locked() { return locked; }, get keen() { return quick > 1.5; }, // likely to climb soon
    reset() { avg = 1 / 60; slow = quick = 0; wait = SETTLE; trial = null; first = downs = 0; locked = false; },
    /** canClimb: is there a rung above that has not already failed. bold: would that rung rebuild shaders. */
    step(dt, rest, canClimb, bold, canDrop = true) {
      if (locked || dt <= 0 || dt >= 0.1) return { move: 0 }; // a tab coming back is not a slow frame
      if (wait > 0) { wait -= dt; if (wait <= 0) avg = dt; return { move: 0 }; }
      avg += (dt - avg) * 0.06;
      slow = avg > SLOW ? slow + dt : 0; quick = avg < QUICK && dt < 0.03 ? quick + dt : Math.max(0, quick - dt * 4);
      if (trial) {
        trial.t += dt;
        if (trial.dir > 0) { // a step up has to hold the speed we had
          if ((avg > SLOW || avg > trial.was * 1.35) && trial.t > 0.5) { if (rest) { moved(-1); trial = null; return { move: -1, failed: true }; } return { move: 0 }; }
          if (trial.t > TRIAL) trial = null;
        } else if (trial.t > TRIAL * 0.7 && rest) { // steps down have to help, otherwise the picture is not what is slow
          const steps = ++downs; trial = null;
          if (steps >= 2 && avg > SLOW && avg > first * 0.94) { locked = true; return { move: 2 }; } // power saving or a busy processor: put the picture back and leave it
        }
        return { move: 0 };
      }
      if (slow > 1.2 && rest && canDrop) { if (!downs) first = avg; moved(-1); return { move: -1 }; }
      if (quick > CLIMB && canClimb && rest >= (bold ? 2 : 1)) { downs = 0; moved(1); return { move: 1 }; }
      return { move: 0 };
    },
  };
}

/** parts: field, stadium, lighting and players, filled in once the park has been built. */
export function createQuality(renderer, parts, camera) {
  const small = window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900, start = small ? 1 : 2, pace = createPace();
  let mode = storage.get('quality', 'auto'), ratio = 1, w = 1, h = 1, top = RUNGS.length - 1, shown = '', built = -1;
  let rung = Math.max(1, Math.min(top, +storage.get('autoRung', start) || start)); // pick up where this device settled last time
  if (!['auto', 'low', 'high'].includes(mode)) mode = 'auto';
  const dpr = () => window.devicePixelRatio || 1;
  const wide = (r) => Math.min(dpr(), RUNGS[r][1]) * (r === FLOOR && dpr() < 1.5 ? 0.85 : 1);
  const level = () => LEVEL[mode === 'auto' ? RUNGS[rung][0] : mode];
  const target = () => (mode === 'low' ? Math.min(dpr(), 1.25) * 0.8 : mode === 'high' ? Math.min(dpr(), 2) : wide(rung));
  const same = (a, b) => RUNGS[a][0] === RUNGS[b][0] && wide(a) === wide(b); // on a plain screen some rungs are identical
  const next = (dir) => { let r = rung + dir; while (r > FLOOR && r < top && same(r, rung)) r += dir; return r < FLOOR || r > top || same(r, rung) ? rung : r; };
  function size() { ratio = target(); renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); if (parts.players) parts.players.opts.height = h * ratio; }
  function apply() {
    size();
    const l = level(); if (!parts.players || l === shown) return; shown = l;
    parts.field.setDetail(l.detail); parts.stadium.setCrowd(l.crowd); parts.lighting.setShadows(l.shadows);
    Object.assign(parts.players.opts, { fine: l.fine, most: l.most, real: l.shadows.length > 0 });
  }
  return {
    get mode() { return mode; }, get ratio() { return ratio; }, get step() { return mode === 'auto' ? `${RUNGS[rung][0]} ${ratio.toFixed(2)}` : mode; }, get rung() { return rung; },
    set(m) { mode = m; storage.set('quality', m); pace.reset(); top = RUNGS.length - 1; rung = start; storage.set('autoRung', rung); apply(); },
    resize(nw, nh) { w = nw; h = nh; size(); },
    init: apply,
    /** rest: 0 while the ball is live, 1 between pitches, 2 in a break, when a short hitch passes unnoticed */
    frame(dt, rest) {
      if (mode !== 'auto') return;
      const up = next(1), to = LEVEL[RUNGS[up][0]].shadows, build = to.length !== level().shadows.length && to.length > 0;
      if (build && built !== up && rest && pace.keen && parts.lighting && parts.lighting.rehearse(to, camera)) built = up;
      const { move, failed } = pace.step(dt, rest, up !== rung && (!build || built === up), RUNGS[up][0] !== RUNGS[rung][0], next(-1) !== rung);
      if (!move) return;
      if (move === 2) rung = Math.max(rung, start); else { const to = next(move); if (failed) top = to; rung = to; }
      storage.set('autoRung', Math.max(rung, 1)); apply();
    },
  };
}
