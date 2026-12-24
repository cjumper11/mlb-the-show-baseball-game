import test from 'node:test';
import assert from 'node:assert/strict';
import { createCalibration, timingShift } from '../src/view/calibrate.js';
import { createGame } from '../src/game/index.js';
import { STEP, USER_LEAD } from '../src/game/constants.js';

const memory = () => { const m = new Map(); return { get: (k, d) => m.get(k) ?? d, set: (k, v) => m.set(k, v) }; };

test('a steady habit is mostly taken off, capped, and settles instead of running away', () => {
  assert.equal(timingShift([0.04, 0.04]), 0);
  assert.ok(Math.abs(timingShift(Array(8).fill(0.04)) + 0.028) < 1e-9);
  assert.equal(timingShift(Array(8).fill(0.12)), -0.045);
  assert.equal(timingShift(Array(8).fill(-0.12)), 0.045);
  const store = memory(), c = createCalibration(store);
  for (let i = 0; i < 60; i++) { const s = c.shift('mouse'); c.add('mouse', 0.04 + s, s); }
  assert.ok(Math.abs(c.shift('mouse') + 0.028) < 1e-6); assert.equal(c.shift('touch'), 0);
  assert.equal(createCalibration(store).shift('mouse'), c.shift('mouse'), 'remembered');
  c.add('touch', 0.3, 0); assert.equal(store.get('timing.touch', 'none'), 'none');
});

test('damaged saved data is ignored', () => {
  for (const bad of ['{', 'null', '{"a":1}', '["x",null]']) assert.equal(createCalibration({ get: () => bad, set() {} }).shift('mouse'), 0);
});

test('the game applies the shift to the swing error and limits it', () => {
  const errAt = (shift) => {
    const g = createGame({ seed: 3, difficulty: 'rookie' }), s = g.state;
    g.input.setTimingShift(shift);
    while (s.phase !== 'pitch' || s.pitch.t < s.pitch.duration - USER_LEAD) g.update(STEP);
    g.input.swing('normal');
    return s.swing.err;
  };
  const base = errAt(0);
  assert.ok(Math.abs(errAt(-0.02) - base + 0.02) < 1e-9);
  assert.ok(Math.abs(errAt(-5) - base + 0.045) < 1e-9); assert.equal(errAt(NaN), base);
});
