import { PATH_POINTS, STEP } from './constants.js';
import { DUGOUT, faceToward, moveToward, setAction, travelTime } from './actors.js';
import { simulateFlight } from './flight.js';
import {
  RELEASE_TIME, assignCoverage, bagSpot, fieldSpeed, gap, isInfielder, needsRelay, planChase, reaction, throwTime,
} from './fielding.js';
import { createRunner, inTransit, isForced, isLive, planAdvance, planTagUps, runnerEta, stepRunner } from './running.js';
import { addRuns, isWalkOff, battingSide } from './rules.js';

const HARD_LIMIT = 13; // seconds; every play is settled by then
const HIT_NAMES = [null, 'Single', 'Double', 'Triple', 'Home run'];

/** Ball settles into the glove, then travels with its holder. */
export function carryBall(ball, holder, dt) {
  const dx = holder.x + Math.sin(holder.facing) * 1.1 - ball.x, dz = holder.z - Math.cos(holder.facing) * 1.1 - ball.z;
  const dy = 3.6 - ball.y, s = Math.min(1, (45 * dt) / (Math.hypot(dx, dy, dz) || 1));
  ball.x += dx * s; ball.y += dy * s; ball.z += dz * s;
}

/**
 * One batted ball from contact to dead ball. step(dt) returns null while live, then a summary:
 * {kind:'foul'|'hit'|'out'|'choice'|'error', text, detail, bases, runs, rbi, outs, sacFly, scorers}
 */
export function createPlay({ state, rng, emit, fielders, batterActor, runnerActors, innings, contact, velocity, ambient }) {
  const ball = state.ball;
  const flight = simulateFlight(ball, velocity, contact.launch);
  const outsBefore = state.outs;
  const runners = [createRunner(batterActor, 0), ...runnerActors.map((a) => createRunner(a, a.base))];
  const batter = runners[0];
  const homeRun = flight.homeRunIdx >= 0;
  const landing = flight.first * STEP;
  const pick = homeRun ? null : planChase(flight, fielders);
  const alive = pick ? pick.caught || flight.fair : homeRun;
  const chaser = pick ? fielders[pick.role] : null;
  const duty = pick ? assignCoverage(pick.role, pick.x, pick) : null;
  const rnd = (n) => Math.round(n);
  const distance = rnd(flight.distance);

  let t = 0, mode = 'flight', holder = null, readyAt = 0, thr = null, loose = null, dest = null, carry = 0;
  let pendingRuns = 0, runs = 0, endAt = Infinity, thrownIn = false, finished = null;
  let caught = false, bobbled = false, forceOut = false, playOuts = 0, over = false, batterOutKind = null;
  const scorers = [];

  if (landing > 0.9 && contact.launch > 10) state.landing = { x: flight.xs[flight.first], z: flight.zs[flight.first], t: landing };
  if (homeRun) for (const r of runners) r.target = 4;
  else if (alive) planAdvance({ runners, pick, flight, outs: state.outs, rng, landing });
  else runners.forEach((r) => { r.target = r.from === 0 ? 1 : r.from; });
  if (pick?.caught) batter.target = 1;

  const retire = (r) => {
    r.actor.route = [DUGOUT[r.actor.team]]; r.actor.leaving = true; r.actor.base = 0;
  };
  function award(n) {
    if (!n) return;
    runs += n;
    addRuns(state, n);
    emit({ type: 'run', team: battingSide(state), count: n });
  }
  function flushRuns() {
    if (!pendingRuns || state.outs >= 3 || (pick?.caught && !caught)) return; // nothing counts under a ball about to be caught
    if (runners.some((r) => inTransit(r) && isForced(r, runners))) return;
    if (state.half === 'bottom' && state.inning >= innings && !homeRun) {
      // Only the winning run counts on a walk-off that stays in the park.
      const need = state.teams.away.runs - state.teams.home.runs + 1;
      if (pendingRuns >= need) { scorers.length -= pendingRuns - need; pendingRuns = need; }
    }
    award(pendingRuns); pendingRuns = 0;
    if (isWalkOff(state, innings)) { over = true; endAt = Math.min(endAt, t + 0.6); }
  }
  function score(r) {
    r.scored = true; retire(r);
    if (!over && state.outs < 3) { scorers.push(r.player); pendingRuns++; } // too late after the third out or a walk-off
  }
  function out(r, kind) {
    if (state.outs >= 3 || over) return;
    const forced = isForced(r, runners);
    r.out = true; retire(r);
    state.outs++; playOuts++;
    if (r === batter) batterOutKind = kind; else if (forced) forceOut = true;
    emit({ type: 'out', kind });
    if (state.outs >= 3) {
      if (!(forced || (r === batter && (caught || r.base === 0)))) { const n = pendingRuns; pendingRuns = 0; award(n); }
      else { scorers.length -= pendingRuns; pendingRuns = 0; }
      endAt = Math.min(endAt, t + 0.5);
    }
  }

  function flyKind() {
    if (contact.launch < 17) return 'line';
    return Math.hypot(pick.x, pick.z) < 165 ? 'pop' : 'fly';
  }
  function gain(f, wait) {
    holder = f; mode = 'held'; readyAt = t + wait; dest = null; thr = null;
  }
  function fieldBall() {
    if (pick.caught) {
      caught = true;
      setAction(chaser, 'catch'); emit({ type: 'catch' });
      gain(chaser, 0.35);
      out(batter, flyKind());
      if (state.outs < 3) planTagUps({ runners, pick, t, rng });
      return;
    }
    if (isInfielder(pick.role) && !bobbled && rng.chance(contact.exitVelo > 98 ? 0.05 : 0.018)) {
      bobbled = true; mode = 'loose';
      const a = rng.range(0, Math.PI * 2);
      loose = { t: 0, vx: Math.cos(a) * 4, vz: Math.sin(a) * 4, vy: 7 };
      return;
    }
    setAction(chaser, 'field'); emit({ type: 'catch' });
    gain(chaser, isInfielder(pick.role) ? 0.3 : 0.6);
  }

  /** Best thing to do with the ball right now: {k, by:'throw'|'carry', to} or null to hold. */
  function choosePlay() {
    const options = [];
    for (const r of runners) {
      if (!inTransit(r)) continue;
      const forced = isForced(r, runners);
      for (const k of new Set(forced ? [r.base + 1] : [r.target])) {
        const eta = runnerEta(r, k, t), bag = bagSpot(k), man = fielders[duty.cover[k]];
        const walk = travelTime(gap(holder, bag) - 1, 23, holder.v);
        const pass = !man || man === holder || needsRelay(holder, bag) ? Infinity
          : Math.max(RELEASE_TIME + throwTime(holder, bag, holder.role), travelTime(gap(man, bag) - 1, fieldSpeed(man.role), man.v) + 0.05);
        const by = walk < pass + (gap(holder, bag) < 14 ? 0.25 : 0) ? 'carry' : 'throw';
        options.push({ k, by, to: man, margin: eta - (by === 'carry' ? walk : pass) - (forced ? 0 : 0.12) });
      }
    }
    const good = options.filter((o) => o.margin > (state.outs === 2 ? 0.02 : 0.12));
    if (good.length) return good.reduce((a, b) => ((state.outs === 2 ? b.margin > a.margin : b.k > a.k) ? b : a));
    // Nobody gettable: a close one still draws a throw.
    const close = options.filter((o) => o.by === 'throw' && o.margin > -0.5).sort((a, b) => b.margin - a.margin)[0];
    return close ?? null;
  }
  function throwIn() {
    const relay = duty.cutoff && fielders[duty.cutoff], second = fielders[duty.cover[2]];
    const lead = Math.max(0, ...runners.filter(isLive).map((r) => r.target % 4));
    if (relay && relay !== holder && gap(holder, bagSpot(2)) > 150) return { k: 0, by: 'throw', to: relay };
    const k = lead === 1 ? 2 : lead === 2 ? 3 : 2;
    const man = fielders[duty.cover[k]];
    return man && man !== holder && !needsRelay(holder, bagSpot(k)) ? { k, by: 'throw', to: man } : second !== holder ? { k: 2, by: 'throw', to: second } : null;
  }
  const bagUnder = (f) => [1, 2, 3, 4].find((k) => gap(f, bagSpot(k)) < 3) ?? 0;

  function decide() {
    const at = bagUnder(holder);
    if (at && runners.some((r) => inTransit(r) && r.base + 1 === at && runnerEta(r, at, t) < 1.2)) return; // wait with the tag
    let p = choosePlay();
    if (!p && !isInfielder(holder.role) && !thrownIn) p = throwIn();
    if (!p) return;
    dest = p;
    if (p.by === 'throw') setAction(holder, 'throw', true);
  }

  function catchSpot(p) { return p.k ? bagSpot(p.k) : duty.cutoffSpot; }
  function release() {
    const spot = catchSpot(dest), d = gap(ball, spot);
    const arrive = travelTime(gap(dest.to, spot) - 1.5, fieldSpeed(dest.to.role), dest.to.v);
    const dur = Math.max(0.12, d / (throwTime({ x: 0, z: 0 }, { x: 1, z: 0 }, holder.role) ** -1));
    if (arrive > dur) { holder.actionT = Math.min(holder.actionT, RELEASE_TIME); return; } // hold until he is there
    thr = { ...dest, t: 0, dur, x0: ball.x, y0: ball.y, z0: ball.z, x1: spot.x, z1: spot.z, arc: 4.02 * dur * dur };
    if (!isInfielder(holder.role)) thrownIn = true;
    mode = 'throw'; holder = null; dest = null;
    emit({ type: 'throw' });
  }

  function stepBall(dt) {
    if (mode === 'flight') {
      const i = Math.min(flight.xs.length - 1, rnd(t / STEP));
      ball.x = flight.xs[i]; ball.y = flight.ys[i]; ball.z = flight.zs[i];
      if (flight.bounces.has(i)) emit({ type: 'bounce' });
      if (flight.wallIdx === i && i > 0) emit({ type: 'wall' });
      if (homeRun && i === flight.homeRunIdx) {
        emit({ type: 'homeRun', distance });
        for (const r of runners) scorers.push(r.player);
        award(runners.length);
        endAt = Math.max(landing, t + 2.2);
      }
      if (i === flight.groundRuleIdx) groundRule(); // only reached when nobody gloved it first
      if ((homeRun || flight.groundRuleIdx >= 0) && i === flight.xs.length - 1) ball.visible = false;
      if (alive && pick && !pick.unreachable && t >= pick.t - 1e-6) fieldBall();
      else if (!alive && (t >= flight.fairIdx * STEP || t > 2.4)) finished = { kind: 'foul' };
    } else if (mode === 'loose') {
      loose.t += dt; loose.vy -= 32 * dt;
      ball.x += loose.vx * dt; ball.z += loose.vz * dt; ball.y = Math.max(0.12, ball.y + loose.vy * dt);
      if (loose.t > 0.95) { setAction(chaser, 'field', true); gain(chaser, 0.3); }
    } else if (mode === 'throw') {
      thr.t += dt;
      const s = Math.min(1, thr.t / thr.dur);
      ball.x = thr.x0 + (thr.x1 - thr.x0) * s; ball.z = thr.z0 + (thr.z1 - thr.z0) * s;
      ball.y = thr.y0 + (4 - thr.y0) * s + 4 * thr.arc * s * (1 - s);
      if (s >= 1) { setAction(thr.to, 'catch', true); emit({ type: 'catch' }); gain(thr.to, 0.22); }
    } else {
      carryBall(ball, holder, dt);
      if (dest?.by === 'throw') { if (holder.actionT >= RELEASE_TIME) release(); }
      else if (t >= readyAt && state.outs < 3) decide();
    }
  }
  function groundRule() {
    for (const r of runners) {
      if (!isLive(r)) continue;
      r.target = r.from + 2 >= 4 ? 4 : r.from + 2;
      r.readUntil = 0;
      const pts = PATH_POINTS.slice(r.base + 1, r.target + 1);
      r.base = r.target;
      if (r.target === 4) { score(r); r.actor.route = [...pts, DUGOUT[r.actor.team]]; }
      else r.actor.route = pts;
      r.awarded = true;
    }
    flushRuns();
    endAt = t + 1.2;
  }

  function stepFielders(dt) {
    for (const role in fielders) {
      const f = fielders[role];
      if (f === holder) {
        if (dest?.by === 'carry' && !(t < readyAt)) {
          const p = bagSpot(dest.k);
          setAction(f, 'run');
          if (moveToward(f, p.x, p.z, 23, dt)) { setAction(f, 'ready'); dest = null; }
          else if (t > readyAt + 0.5 && !runners.some(inTransit)) dest = null;
        } else {
          f.v = 0;
          if (dest) { const p = catchSpot(dest); faceToward(f, p.x, p.z, dt, 16); }
        }
        continue;
      }
      if (t < reaction(role)) continue;
      let goal = null, live = false;
      if (homeRun) {
        // The nearest outfielder goes back on it, then watches.
        const e = flight.homeRunIdx, d = gap(f, { x: flight.xs[e], z: flight.zs[e] });
        if (role.endsWith('F') && d < 170 && t < flight.homeRunIdx * STEP) goal = { x: flight.xs[e] * 0.95, z: flight.zs[e] * 0.95 };
      } else if (!pick) goal = null;
      else if (f === chaser && (mode === 'flight' || mode === 'loose')) {
        goal = mode === 'loose' ? { x: ball.x, z: ball.z } : pick; live = true;
      } else {
        const k = duty.cover.indexOf(role);
        if (alive && k > 0) goal = bagSpot(k);
        else if (alive && role === duty.cutoff) goal = duty.cutoffSpot;
        else if (alive && role === duty.backup && gap(f, pick) > 28) goal = pick;
      }
      if (thr?.to === f && mode === 'throw') { const c = catchSpot(thr); goal = c; }
      const busy = (f.action === 'throw' || f.action === 'catch' || f.action === 'field') && f.actionT < 0.45;
      if (live && mode === 'flight' && pick.t - t < 0.2 && gap(f, pick) < 6) setAction(f, pick.y > 3 ? 'catch' : 'field');
      const moving = goal && !moveToward(f, goal.x, goal.z, fieldSpeed(role), dt, { soft: !live });
      if (!moving) { f.v = 0; faceToward(f, ball.x, ball.z, dt); }
      if (live && (f.action === 'catch' || f.action === 'field') && mode === 'flight') continue;
      if (!busy || (moving && f.v > 8)) setAction(f, moving ? 'run' : 'ready');
    }
  }
  function stepRunners(dt) {
    for (const r of runners) {
      if (!isLive(r) || r.awarded) { ambient(r.actor, dt); continue; }
      if (r === batter && t < r.startAt) continue;
      if (homeRun && t > flight.homeRunIdx * STEP) r.speed = 21;
      const touched = stepRunner(r, t, dt);
      if (r === batter && r.actor.role === 'batter') r.actor.role = 'runner';
      if (touched === 4 && !homeRun) score(r);
      else if (touched === 4) { r.scored = true; retire(r); }
    }
  }
  function checkBags() {
    if (mode !== 'held') return;
    const k = bagUnder(holder);
    if (!k) return;
    for (const r of [...runners].sort((a, b) => b.base - a.base)) {
      if (!inTransit(r) || r.base + 1 !== k) continue;
      const forced = isForced(r, runners);
      if (forced) out(r, r === batter ? 'ground' : 'force');
      else if (t >= readyAt - 0.18 && gap(r.actor, PATH_POINTS[k]) < 4.5) out(r, 'tag');
    }
  }

  function summary() {
    const scoredN = runs;
    const base = homeRun ? 4 : batter.out ? batter.base : Math.max(1, batter.base);
    const res = { runs: scoredN, scorers, outs: playOuts, bases: 0, rbi: scoredN, sacFly: false, exitVelo: rnd(contact.exitVelo), distance };
    const ev = `${res.exitVelo} mph, ${distance} ft`;
    const inField = pick ? pick.role : '';
    if (batter.out && (caught || batter.base === 0)) {
      res.kind = 'out';
      const dp = playOuts > 1;
      res.sacFly = caught && scoredN > 0;
      res.text = dp ? 'Double play' : res.sacFly ? 'Sacrifice fly'
        : { line: 'Line out', pop: 'Pop out', fly: 'Fly out', ground: 'Ground out' }[batterOutKind];
      if (dp && !caught) res.rbi = 0;
      res.detail = `${flight.fair || !caught ? '' : 'Foul, '}to ${inField}`;
      res.detail = res.detail[0].toUpperCase() + res.detail.slice(1);
    } else if (bobbled && base === 1 && !forceOut) {
      Object.assign(res, { kind: 'error', text: 'Reached on error', detail: `Error ${inField}`, rbi: 0 });
    } else if ((forceOut || playOuts) && isInfielder(inField) && base === 1) {
      Object.assign(res, { kind: 'choice', text: "Fielder's choice", detail: `To ${inField}` });
    } else {
      const text = homeRun && scoredN === 4 ? 'Grand slam' : batter.awarded ? 'Ground-rule double' : HIT_NAMES[base];
      Object.assign(res, { kind: 'hit', text, bases: base, detail: scoredN ? `${ev} - ${scoredN} run${scoredN > 1 ? 's' : ''} in` : ev });
    }
    return res;
  }

  function settle() {
    // Timeout or dead ball: everyone still moving is given the base he was heading for.
    for (const r of runners) {
      if (!inTransit(r)) continue;
      const pts = PATH_POINTS.slice(r.base + 1, r.target + 1);
      r.base = r.target;
      if (r.target === 4) {
        if (homeRun) { r.scored = true; retire(r); } else if (!over && state.outs < 3) score(r);
        r.actor.route = [...pts, DUGOUT[r.actor.team]]; r.actor.leaving = true;
      } else r.actor.route = pts;
    }
    if (!homeRun && !over) flushRuns();
    state.bases.fill(null);
    for (const r of runners) {
      if (!isLive(r)) continue;
      r.actor.base = r.base; r.actor.role = 'runner';
      if (state.outs < 3) state.bases[r.base - 1] = r.player;
    }
  }

  return {
    flight, pick, runners, contact,
    get holder() { return holder; },
    get time() { return t; },
    step(dt) {
      t += dt;
      if (state.landing) { state.landing.t = landing - t; if (state.landing.t <= 0 || caught) state.landing = null; }
      stepRunners(dt);
      stepFielders(dt);
      stepBall(dt);
      if (finished) {
        state.landing = null;
        // Foul: batter walks back; nobody advanced.
        batter.actor.role = 'batter';
        return finished;
      }
      checkBags();
      flushRuns();
      const quiet = mode === 'held' && !dest && t >= readyAt && !runners.some(inTransit) && (isInfielder(holder.role) || thrownIn);
      carry = quiet ? carry + dt : 0;
      // Never freeze a ball in mid-air: unless it left the park, somebody must have it first.
      const secured = mode === 'held' || !ball.visible || homeRun || batter.awarded;
      if (carry < 0.35 && !(t >= endAt && secured) && t < HARD_LIMIT) return null;
      settle();
      state.landing = null;
      return summary();
    },
  };
}
