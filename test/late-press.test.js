import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game/index.js';
import { STEP } from '../src/game/constants.js';

const seen = new Map(), on = (k, f) => { if (!seen.has(k)) seen.set(k, []); seen.get(k).push(f); };
const page = { addEventListener: on };
globalThis.window = page;
const { createInput } = await import('../src/view/input.js');

/** Presses the space bar `waits` seconds after a pitch was taken; returns how many went to the skip. */
function pressAfterTake(waits) {
  const g = createGame({ seed: 8, difficulty: 'veteran' }), s = g.state; let skips = 0;
  seen.clear();
  const input = createInput({ addEventListener: () => {}, parentElement: page }, { camera: {}, audio: { unlock() {} }, onSkip: () => { skips++; g.input.skip(); }, pitchTypes: [] });
  input.attach(g); input.setEnabled(true);
  while (s.phase !== 'result') g.update(STEP);
  g.drainEvents(); let late = 0;
  for (const w of waits) {
    while (s.phase === 'result' && s.phaseT < w) g.update(STEP);
    for (const f of seen.get('keydown')) f({ key: ' ', timeStamp: 0, preventDefault() {} });
    late += g.drainEvents().filter((e) => e.type === 'lateSwing').length;
  }
  g.update(STEP);
  return { skips, late, phase: s.phase };
}
test('no press after a taken pitch goes unanswered', () => {
  for (const w of [0.02, 0.2, 0.34]) assert.deepEqual(pressAfterTake([w]), { skips: 0, late: 1, phase: 'result' }, `${w}`);
  for (const w of [0.38, 0.5, 0.65, 0.9]) assert.deepEqual(pressAfterTake([w]), { skips: 1, late: 0, phase: 'prePitch' }, `${w}`);
});
test('a second press just after a late swing does not hide its answer', () => {
  assert.deepEqual(pressAfterTake([0.1, 0.45]), { skips: 0, late: 1, phase: 'result' });
  assert.deepEqual(pressAfterTake([0.1, 0.8]), { skips: 1, late: 1, phase: 'prePitch' });
});
