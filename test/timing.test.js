import test from 'node:test';
import assert from 'node:assert/strict';
import { createTiming } from '../src/game/timing.js';
import { USERS, playGame } from './autoplay.js';

const feed = (t, ms) => { for (const v of ms) t.learn(v / 1000 - t.offset); return t.offset * 1000; };

test('a steady offset is learned, scatter and wild guesses are not', () => {
  assert.equal(feed(createTiming(), [40, 40, 40, 40]), 0, 'waits for enough swings');
  assert.ok(Math.abs(feed(createTiming(), [40, 38, 45, 41, 36, 44, 40]) - 28) < 2);
  assert.ok(Math.abs(feed(createTiming(), [-30, 35, -20, 25, 2, -5, 30, -28])) < 5);
  assert.equal(feed(createTiming(), [300, 280, -400, 500, 250, 300]), 0);
  assert.ok(Math.abs(feed(createTiming(), Array(20).fill(110)) - 45) < 1e-6, 'and it has a limit');
});
test('it survives saving, and bad saved data', () => {
  const a = createTiming(), b = createTiming(); feed(a, [30, 32, 28, 31, 30, 29]); b.load(a.save());
  assert.ok(Math.abs(a.offset - b.offset) < 0.001);
  b.load(['', 'x', NaN, 9999]); assert.deepEqual(b.save(), []); b.load(undefined); assert.equal(b.offset, 0);
});
test('a player with a late screen gets the bat on more balls', () => {
  const run = (learn) => { let k = 0; for (let i = 0; i < 12; i++) { const r = playGame({ seed: 40 + i, difficulty: 'legend', user: { ...USERS.average, bias: 0.05 }, onStep: (s, g) => { if (!learn) g.timing.offset = 0; } }); for (const b of r.state.boxScore.away.batters) k += b.k; } return k; };
  assert.ok(run(true) < run(false) * 0.85);
});
