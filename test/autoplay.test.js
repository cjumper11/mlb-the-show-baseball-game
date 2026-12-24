// Whole-game behaviour that needs only a few games.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game/index.js';
import { STEP } from '../src/game/constants.js';
import { playGame } from './autoplay.js';

test('same seed and inputs replay identically', () => {
  const a = playGame({ seed: 5 }), b = playGame({ seed: 5 });
  assert.equal(a.steps, b.steps); assert.deepEqual(a.state.boxScore, b.state.boxScore);
});

test('a user who never swings still gets through a batting half on walks and called strikeouts', () => {
  const g = createGame({ seed: 3 });
  let n = 0;
  while (g.state.phase !== 'halfBreak' && n++ < 120 * 1200) g.update(STEP);
  assert.equal(g.state.half, 'bottom'); assert.equal(g.state.boxScore.home.pitcher.outs, 3);
});

test('skip shortens waits; meter pressed early queues; input in the wrong phase is ignored', () => {
  const g = createGame({ seed: 3 }), s = g.state;
  g.input.meterPress(); assert.equal(s.meter.active, false);
  g.input.swing('normal'); assert.equal(s.swing, null);
  while (s.phase !== 'result') g.update(STEP);
  for (let i = 0; i < 60; i++) g.update(STEP);
  g.input.skip(); g.update(STEP); assert.equal(s.phase, 'prePitch');
  while (s.userRole !== 'pitch' || s.phase !== 'prePitch') g.update(STEP);
  g.input.meterPress();
  let n = 0; while (!s.meter.active && n++ < 600) g.update(STEP);
  assert.ok(s.meter.active);
  g.input.setAim(99, -99); assert.ok(s.pitchSel.aimX < 2 && s.pitchSel.aimY > 0);
  while (s.meter.value < s.meter.target) g.update(STEP);
  g.input.meterPress(); assert.equal(s.phase, 'windup');
});
