// Headless scripted user. Uses only the public contract plus the true plate location (blurred by skill).
import { createGame, ZONE } from '../src/game/index.js';
import { createRng } from '../src/game/rng.js';
import { STEP, USER_LEAD } from '../src/game/constants.js';

// Modelled on people: clicks land late and scatter, aim and pitch recognition are imperfect.
// timing and bias in seconds, place and eye in feet, meter as a share of the sweep.
export const USERS = {
  newcomer: { timing: 0.05, bias: 0.02, place: 0.5, eye: 0.45, meter: 0.08 },
  average: { timing: 0.037, bias: 0.01, place: 0.37, eye: 0.33, meter: 0.05 },
  skilled: { timing: 0.022, bias: 0, place: 0.24, eye: 0.2, meter: 0.03 },
};
const PITCHES = ['fastball', 'curveball', 'slider', 'changeup'];

export function playGame({ seed, difficulty = 'veteran', user = USERS.average, innings = 3, onStep, onEvent, pitchPlan, maxSeconds = 7200, mode, moment }) {
  const game = createGame({ seed, difficulty, innings, mode, moment });
  const s = game.state, rng = createRng(seed * 7919 + 13);
  let seen = null, plan = null, meterStop = null, steps = 0;
  const max = maxSeconds / STEP;
  while (s.phase !== 'gameOver' && steps++ < max) {
    if (s.phase === 'pitch' && s.userRole === 'bat') {
      if (seen !== s.pitch) {
        seen = s.pitch; plan = null;
        const px = seen.plateX + rng.gauss(user.eye), py = seen.plateY + rng.gauss(user.eye);
        const inside = px > ZONE.left - 0.1 && px < ZONE.right + 0.1 && py > ZONE.bottom - 0.1 && py < ZONE.top + 0.1;
        const p = inside ? (s.strikes === 2 ? 0.95 : s.balls === 3 && s.strikes === 0 ? 0.1 : 0.66) : s.strikes === 2 ? 0.22 : 0.12;
        if (rng.chance(p)) plan = {
          t: seen.duration - USER_LEAD + (user.bias ?? 0) + rng.gauss(user.timing), kind: s.strikes < 2 && s.batter.power > 70 && rng.chance(0.4) ? 'power' : 'normal',
          x: seen.plateX + rng.gauss(user.place), y: seen.plateY + rng.gauss(user.place),
        };
      }
      if (plan && s.pitch.t >= plan.t) { game.input.setPci(plan.x, plan.y); game.input.swing(plan.kind); plan = null; }
    }
    if (s.phase === 'prePitch' && s.userRole === 'pitch') {
      if (!s.meter.active && meterStop === null) {
        const c = pitchPlan ? pitchPlan(s, rng) : mixPitch(s, rng);
        game.input.selectPitch(c.type); game.input.setAim(c.x, c.y); game.input.meterPress();
        meterStop = s.meter.target + rng.gauss(user.meter);
      } else if (s.meter.active && s.meter.value >= meterStop) { game.input.meterPress(); meterStop = null; }
    } else if (s.phase !== 'prePitch') meterStop = null;
    game.update(STEP);
    const ev = game.drainEvents();
    if (onEvent) for (const e of ev) onEvent(e, s, game);
    if (onStep) onStep(s, game);
  }
  return { game, state: s, steps, ended: s.phase === 'gameOver' };
}
function mixPitch(s, rng) {
  const type = PITCHES[Math.floor(rng.next() * 4)];
  if (s.balls === 3) return { type: 'fastball', x: rng.range(-0.4, 0.4), y: rng.range(2, 3) };
  const waste = rng.chance(s.strikes === 2 ? 0.45 : 0.2);
  const sx = rng.chance(0.5) ? 1 : -1;
  if (waste) return type === 'fastball' ? { type, x: 0.4 * sx, y: 3.8 } : { type, x: 0.6 * sx, y: 1.2 };
  return { type, x: 0.55 * sx, y: rng.chance(0.5) ? 1.85 : 3.1 };
}

/** Totals over many games, for one difficulty and skill. */
export function season({ games, difficulty, user, seed0 = 1, pitchPlan, onStep, innings }) {
  const blank = () => ({ ab: 0, h: 0, r: 0, bb: 0, k: 0, hr: 0, pitches: 0 });
  const t = { games: 0, wins: 0, away: blank(), home: blank(), results: {}, calls: {}, seconds: 0, evs: [], contacts: [] };
  let contact = null;
  for (let i = 0; i < games; i++) {
    const g = playGame({ seed: seed0 + i, difficulty, user, pitchPlan, onStep, innings, onEvent: (e, s) => {
      const side = s.half === 'top' ? 'away' : 'home';
      if (e.type === 'contact') contact = [e.exitVelo, e.launchAngle];
      if (e.type === 'hitResult' && side === 'away') t.contacts.push(contact);
      if (e.type === 'hitResult') { const k = side + ' ' + e.text; t.results[k] = (t.results[k] ?? 0) + 1; t.evs.push([side, e.exitVelo, e.distance]); }
      if (e.type === 'call') { const k = side + ' ' + e.call; t.calls[k] = (t.calls[k] ?? 0) + 1; }
    } });
    if (!g.ended) throw new Error(`game ${seed0 + i} on ${difficulty} never ended`);
    t.games++; t.seconds += g.steps * STEP;
    if (g.state.winner === 'away') t.wins++;
    for (const side of ['away', 'home']) for (const b of g.state.boxScore[side].batters) for (const k of ['ab', 'h', 'r', 'bb', 'k', 'hr']) t[side][k] += b[k];
  }
  for (const side of ['away', 'home']) {
    const b = t[side]; b.pa = b.ab + b.bb; b.avg = b.h / b.ab; b.kRate = b.k / b.pa; b.hrRate = b.hr / b.pa; b.bbRate = b.bb / b.pa; b.runsPerGame = b.r / games;
  }
  t.winRate = t.wins / games; t.minutes = t.seconds / 60 / games;
  return t;
}
export const line = (n, b) => `${n}: avg ${b.avg.toFixed(3)} K ${(b.kRate * 100).toFixed(1)}% BB ${(b.bbRate * 100).toFixed(1)}% HR ${(b.hrRate * 100).toFixed(1)}% R/G ${b.runsPerGame.toFixed(2)}`;
