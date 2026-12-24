import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game/index.js';
import { STEP, USER_LEAD } from '../src/game/constants.js';

const toPitch = (g, before) => { while (g.state.phase !== 'pitch' || g.state.pitch.t < g.state.pitch.duration - before) g.update(STEP); };

test('a press reads the same time whichever frame it lands in', () => {
  const errs = [0, 0.004, 0.012, 0.03].map((age) => {
    const g = createGame({ seed: 5, difficulty: 'veteran' });
    toPitch(g, USER_LEAD + age); g.input.swing('normal', age);
    return g.state.swing.err;
  });
  for (const e of errs) assert.ok(Math.abs(e) <= STEP + 1e-9, `${e}`);
  const g = createGame({ seed: 5 }); toPitch(g, 0.1); g.input.swing('normal', 99);
  assert.ok(g.state.swing.err <= USER_LEAD - 0.1 + 0.05 + STEP);
});

test('a press after the catch is answered once and changes nothing', () => {
  for (const wait of [0.01, 0.1, 0.25]) {
    const g = createGame({ seed: 8, difficulty: 'veteran' }), s = g.state;
    while (s.phase !== 'result') g.update(STEP);
    g.drainEvents();
    const before = JSON.stringify([s.balls, s.strikes, s.outs, s.bases]);
    for (let t = 0; t < wait; t += STEP) g.update(STEP);
    assert.equal(g.input.swing('normal'), true); assert.equal(g.input.swing('normal'), false);
    const e = g.drainEvents().filter((x) => x.type === 'lateSwing');
    assert.equal(e.length, 1); assert.ok(e[0].timingMs > 90 && e[0].timingMs < 500, `${e[0].timingMs}`);
    assert.equal(s.swing, null); assert.equal(JSON.stringify([s.balls, s.strikes, s.outs, s.bases]), before);
    while (s.phase !== 'pitch') g.update(STEP);
    assert.equal(s.swing, null);
  }
  const g = createGame({ seed: 8 }); while (g.state.phase !== 'result') g.update(STEP);
  for (let t = 0; t < 0.5; t += STEP) g.update(STEP);
  assert.equal(g.input.swing('normal'), false);
});
