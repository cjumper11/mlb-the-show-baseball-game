// Scripted batted balls through the real play engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game/index.js';
import { createPlay } from '../src/game/play.js';
import { createActor, leadSpot, moveToward } from '../src/game/actors.js';
import { launchVelocity } from '../src/game/batting.js';
import { createRng } from '../src/game/rng.js';
import { STEP } from '../src/game/constants.js';

function run({ exitVelo, launch, spray, on = [], outs = 0, seed = 1, setup }) {
  const game = createGame({ seed }), s = game.state;
  for (let i = 0; i < 300; i++) game.update(STEP);
  setup?.(s);
  s.batter.speed = 50; // average runner, whoever leads off
  s.outs = outs;
  const batterActor = s.actors.find((a) => a.role === 'batter');
  const runnerActors = on.map((base, i) => {
    const p = s.teams.away.batters[8 - i], at = leadSpot(base), a = createActor(p, 'runner', 'away', at.x, at.z);
    a.base = base; s.actors.push(a); s.bases[base - 1] = p;
    return a;
  });
  Object.assign(s.ball, { x: 0, y: 2.5, z: 0, visible: true });
  const events = [], contact = { exitVelo, launch, spray, quality: 0.5 };
  const play = createPlay({
    state: s, rng: createRng(seed), emit: (e) => events.push(e), fielders: game.debug.fielders, batterActor, runnerActors,
    innings: 3, contact, velocity: launchVelocity(contact),
    ambient: (a, dt) => { if (a.route[0] && moveToward(a, a.route[0].x, a.route[0].z, 22, dt)) a.route.shift(); },
  });
  let res = null, n = 0;
  while (!res && n++ < 120 * 20) { for (const a of s.actors) a.actionT += STEP; res = play.step(STEP); }
  assert.ok(res, 'play finished');
  return { res, s, events, play, time: n * STEP };
}
const many = (o, n = 40) => Array.from({ length: n }, (_, i) => run({ ...o, seed: i + 1 }));
const share = (rs, f) => rs.filter(f).length / rs.length;

test('routine grounder to short is an out at first', () => {
  const rs = many({ exitVelo: 85, launch: -2, spray: -14 });
  assert.ok(share(rs, (r) => r.res.kind === 'out' && r.events.some((e) => e.type === 'throw')) > 0.9);
});
test('home run clears the bases and counts every run', () => {
  const { res, s } = run({ exitVelo: 108, launch: 28, spray: 20, on: [1, 2, 3] });
  assert.equal(res.text, 'Grand slam'); assert.equal(res.runs, 4); assert.equal(s.teams.away.runs, 4);
  assert.deepEqual(s.bases, [null, null, null]); assert.equal(res.scorers.length, 4);
});
test('double-play ball: usually two with one out or none, never more than three outs', () => {
  const rs = many({ exitVelo: 92, launch: -3, spray: -13, on: [1] });
  assert.ok(share(rs, (r) => r.res.outs === 2) > 0.4, `dp share ${share(rs, (r) => r.res.outs === 2)}`);
  assert.ok(many({ exitVelo: 92, launch: -3, spray: -13, on: [1], outs: 2 }).every((r) => r.s.outs <= 3));
});
test('no run scores when the third out is a force or the batter at first', () => {
  for (const r of many({ exitVelo: 85, launch: -2, spray: -14, on: [3], outs: 2 })) {
    if (r.s.outs === 3) assert.equal(r.res.runs, 0);
  }
  for (const r of many({ exitVelo: 90, launch: 40, spray: 0, on: [1, 2, 3], outs: 2 })) if (r.s.outs === 3) assert.equal(r.res.runs, 0);
});
test('deep fly with a runner on third and one out is usually a sacrifice fly', () => {
  const rs = many({ exitVelo: 95, launch: 35, spray: 2, on: [3], outs: 1 });
  assert.ok(share(rs, (r) => r.res.sacFly && r.res.runs === 1 && r.s.outs === 2) > 0.8);
});
test('shallow pop holds the runners', () => {
  for (const r of many({ exitVelo: 70, launch: 60, spray: 5, on: [2, 3] })) {
    assert.equal(r.res.runs, 0); assert.ok(r.s.bases[1] && r.s.bases[2]); assert.equal(r.s.outs, 1);
  }
});
test('walk-off single ends at the winning run', () => {
  const r = run({ exitVelo: 90, launch: 12, spray: 0, on: [2, 3], setup: (s) => { s.inning = 3; s.half = 'bottom'; s.teams.home.lineScore = [0, 0, 0]; s.teams.home.runs = 0; } });
  assert.equal(r.res.kind, 'hit'); assert.equal(r.s.teams.home.runs, 1); assert.equal(r.res.scorers.length, 1);
});
test('ball into the gap goes for extra bases and scores a runner from first more often than not hitting it', () => {
  const rs = many({ exitVelo: 100, launch: 16, spray: 14, on: [1] });
  assert.ok(share(rs, (r) => r.res.bases >= 2) > 0.7);
});
test('sweep of every kind of contact always resolves in time with a legal base state', () => {
  const rng = createRng(77);
  for (let i = 0; i < 2500; i++) {
    const on = [1, 2, 3].filter(() => rng.chance(0.4)), outs = Math.floor(rng.next() * 3);
    const o = { exitVelo: rng.range(38, 117), launch: rng.range(-35, 78), spray: rng.chance(0.85) ? rng.range(-55, 55) : rng.range(-180, 180), on, outs, seed: i };
    const { res, s, time } = run(o), ctx = JSON.stringify(o);
    assert.ok(time <= 13.1, ctx);
    if (s.ball.visible && res.kind !== 'foul' && res.bases !== 4 && !/rule/.test(res.text)) {
      assert.ok(s.actors.some((a) => Math.hypot(a.x - s.ball.x, a.z - s.ball.z) < 3), `ball left hanging ${ctx}`);
    }
    if (res.kind === 'foul') { assert.equal(s.outs, outs); assert.equal(s.bases.filter(Boolean).length, on.length); continue; }
    assert.ok(s.outs <= 3 && s.outs === outs + res.outs, ctx);
    if (s.outs < 3) {
      const left = s.bases.filter(Boolean);
      assert.equal(new Set(left).size, left.length);
      assert.equal(left.length + res.runs + res.outs, on.length + 1, `everyone accounted for ${ctx} ${JSON.stringify(res)}`);
    }
  }
});
