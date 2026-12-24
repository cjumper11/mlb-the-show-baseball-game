import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, PITCH_TYPES, ZONE, fenceDistance } from '../src/game/index.js';
import { DIFFICULTY, STEP } from '../src/game/constants.js';
import { createRng } from '../src/game/rng.js';
import { createTeams } from '../src/game/teams.js';
import { createPitch, pitchMph, pitchPosition } from '../src/game/pitch.js';
import { launchVelocity, resolveSwing, timingWindow, userPciRadius } from '../src/game/batting.js';
import { simulateFlight } from '../src/game/flight.js';
import { season, USERS } from './autoplay.js';

const swing = (rng, batter, o = {}) => resolveSwing({
  err: 0, dx: 0, dy: 0, radius: userPciRadius(DIFFICULTY.veteran, batter), window: timingWindow(DIFFICULTY.veteran.window, batter),
  kind: 'normal', batter, ballX: 0, ballY: 2.5, rng, ...o,
});
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;

test('pitches cross the plate exactly where stated and differ in speed and shape', () => {
  const { away, home } = createTeams();
  for (const { pitcher } of [away, home]) {
    const seen = PITCH_TYPES.map(({ id }) => {
      const mph = pitchMph(id, pitcher), p = createPitch({ type: id, pitcher, plateX: 0.4, plateY: 2.1, mph, flight: 1.32 });
      const at = pitchPosition(p, p.duration, {});
      assert.ok(Math.abs(at.x - 0.4) < 1e-9 && Math.abs(at.y - 2.1) < 1e-9 && Math.abs(at.z) < 1e-9);
      assert.ok(p.duration > 0.45 && p.duration < 0.75);
      return { mph, ax: p.path.ax * p.duration ** 2, ay: p.path.ay * p.duration ** 2 };
    });
    const [fb, cb, sl, ch] = seen;
    assert.ok(fb.mph > 90 && fb.mph < 98 && fb.mph - ch.mph > 8 && fb.mph - cb.mph > 13 && fb.mph > sl.mph + 5);
    assert.ok(cb.ay < sl.ay && sl.ay < fb.ay, 'curve drops most, fastball least');
    assert.ok(Math.sign(sl.ax) !== Math.sign(ch.ax), 'slider and changeup break opposite ways');
  }
});

test('timing drives direction by handedness, undercutting drives launch angle', () => {
  const rng = createRng(4), { away } = createTeams();
  const R = away.batters.find((b) => b.hand === 'R'), L = away.batters.find((b) => b.hand === 'L');
  const spray = (batter, err) => avg(Array.from({ length: 400 }, () => swing(rng, batter, { err })).filter((c) => c.hit).map((c) => (Math.abs(c.spray) < 50 ? c.spray : 0)));
  assert.ok(spray(R, -0.02) < -5 && spray(R, 0.02) > 5 && spray(L, -0.02) > 5 && spray(L, 0.02) < -5);
  const la = (dy) => avg(Array.from({ length: 300 }, () => swing(rng, R, { dy })).filter((c) => Math.abs(c.spray) < 48).map((c) => c.launch));
  assert.ok(la(0.25) > la(0) + 5 && la(-0.25) < la(0) - 5);
});

test('a perfect swing is usually hit hard; a far-off one always misses; power trades size for exit velocity', () => {
  const rng = createRng(9);
  for (const batter of createTeams().home.batters) {
    const c = Array.from({ length: 300 }, () => swing(rng, batter));
    assert.ok(c.every((x) => x.hit));
    assert.ok(c.filter((x) => x.exitVelo > 88).length > 200, batter.name);
    const p = Array.from({ length: 300 }, () => swing(rng, batter, { kind: 'power' }));
    assert.ok(avg(p.map((x) => x.exitVelo)) > avg(c.map((x) => x.exitVelo)) + 4);
    assert.equal(swing(rng, batter, { err: -0.13 }).hit, false);
    assert.equal(swing(rng, batter, { dx: 1.6 }).hit, false);
  }
});

test('carry is believable: 100 mph at 28 degrees leaves the park near the lines, 85 mph does not', () => {
  const go = (exitVelo, launch, spray = 40) => simulateFlight({ x: 0, y: 2.5, z: 0 }, launchVelocity({ exitVelo, launch, spray }), launch);
  assert.ok(go(100, 28).homeRunIdx > 0); assert.equal(go(85, 28).homeRunIdx, -1);
  const d = go(100, 28, 0).distance;
  assert.ok(d > 370 && d < 420, `distance ${d}`);
  assert.ok(go(90, 5).distance < 160 && go(80, -10).distance < 40);
  assert.equal(Math.round(fenceDistance(0)), 400); assert.equal(Math.round(fenceDistance(Math.PI / 4)), 330);
});

test('mashing swing on every step fails, and windup presses do not use up the swing', () => {
  let ab = 0, h = 0;
  for (let seed = 1; seed <= 15; seed++) {
    const g = createGame({ seed, difficulty: 'rookie' }), s = g.state;
    while (s.half === 'top' && s.inning === 1 && s.phase !== 'gameOver') {
      g.input.swing('normal');
      if (s.phase === 'windup') assert.equal(s.swing, null);
      g.update(STEP);
    }
    for (const b of s.boxScore.away.batters) { ab += b.ab; h += b.h; }
  }
  assert.ok(ab >= 45 && h / ab < 0.05, `masher hit ${h}/${ab}`);
});

test('repeating one pitch in one spot is punished more than mixing', () => {
  const same = season({ games: 40, difficulty: 'veteran', user: USERS.average, pitchPlan: () => ({ type: 'fastball', x: 0.3, y: 2.3 }) });
  const mixed = season({ games: 40, difficulty: 'veteran', user: USERS.average });
  console.log(`# CPU batting vs repeated fastball ${same.home.avg.toFixed(3)} (${same.home.runsPerGame.toFixed(2)} R/G), vs mix ${mixed.home.avg.toFixed(3)} (${mixed.home.runsPerGame.toFixed(2)} R/G)`);
  assert.ok(same.home.avg > mixed.home.avg + 0.05 && same.home.runsPerGame > mixed.home.runsPerGame);
});

test('a well-timed, well-aimed swing is rewarded: never a random dud', () => {
  const rng = createRng(21), { away } = createTeams();
  for (const batter of away.batters) for (let i = 0; i < 300; i++) {
    const c = swing(rng, batter, { err: rng.range(-0.012, 0.012), dx: rng.range(-0.08, 0.08), dy: rng.range(-0.08, 0.08) });
    assert.ok(c.hit && c.quality > 0.8 && c.exitVelo > 80, `${batter.name} ${c.exitVelo} ${c.quality}`);
  }
});

test('clicking as the ball arrives, or slightly after, still swings; aim locks at the click', () => {
  let tried = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const g = createGame({ seed, difficulty: 'rookie' }), s = g.state;
    while (s.phase !== 'pitch') g.update(STEP);
    while (s.pitch.t < s.pitch.duration + 0.01) g.update(STEP);
    if (s.phase !== 'pitch') continue;
    g.input.setPci(0.5, 2.5); g.input.swing('normal'); assert.ok(s.swing); tried++;
    g.input.setPci(-1, 1); assert.equal(s.pci.x, 0.5);
  }
  assert.ok(tried >= 10);
});

test('early fouls go to the pull side and late ones the other way, for both kinds of hitter', () => {
  for (const hand of ['R', 'L']) for (const err of [-0.05, 0.05]) {
    const rng = createRng(21); let right = 0, n = 0;
    for (let i = 0; i < 3000; i++) {
      const c = resolveSwing({ err, dx: 0.1, dy: 0.05, radius: 0.6, window: 0.09, kind: 'normal', batter: { hand, contact: 65, power: 60 }, ballX: 0, ballY: 2.5, rng });
      if (c.hit && Math.abs(c.spray) > 46) { n++; if (c.spray > 0) right++; }
    }
    const pull = hand === 'R' ? 1 - right / n : right / n;
    assert.ok(n > 200 && (err < 0 ? pull > 0.8 : pull < 0.2), `${hand} ${err} ${pull.toFixed(2)} of ${n}`);
  }
});
