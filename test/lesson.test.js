import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game/index.js';
import { STEP, USER_LEAD } from '../src/game/constants.js';
import { needsLesson } from '../src/view/lesson.js';

/** errs[i]: seconds off on pitch i, or null to let it go. aim: whether the player steers the circle. */
function practise(seed, errs, { aim = null, skip = false } = {}) {
  const g = createGame({ seed, difficulty: 'rookie', mode: 'lesson' }), s = g.state, seen = [], events = [];
  let n = 0, last = null;
  while (s.phase !== 'gameOver' && n++ < 200 / STEP) {
    if (s.phase === 'pitch') {
      if (last !== s.pitch) { last = s.pitch; seen.push({ x: last.plateX, y: last.plateY, type: last.type, duration: last.duration, aiming: s.lesson.aiming }); }
      if (aim) g.input.setPci(...aim(s.pitch));
      const e = errs[seen.length - 1];
      if (e != null && !s.swing && s.pitch.t >= last.duration - USER_LEAD + e) { g.input.swing('normal'); seen.at(-1).swing = { ...s.swing }; }
    }
    if (skip && s.phase === 'result') g.input.skip();
    g.update(STEP); events.push(...g.drainEvents());
    assert.equal(s.userRole, 'bat');
    if (s.phase === 'prePitch') { assert.equal(s.outs, 0); assert.equal(s.strikes, 0); assert.ok(s.bases.every((b) => !b)); }
  }
  return { g, s, seen, events, seconds: n * STEP };
}
const good = [0, 0, 0, 0, 0, 0], at = (p) => [p.plateX, p.plateY];

test('six slow straight pitches, over in under a minute even if nobody swings', () => {
  const real = createGame({ seed: 2, difficulty: 'rookie' }); while (real.state.phase !== 'pitch') real.update(STEP);
  for (let seed = 1; seed <= 12; seed++) for (const errs of [good, [], [0.06, -0.06, 0.1, -0.1, 0.03, 0]]) {
    const { s, seen, seconds } = practise(seed, errs, { aim: at });
    assert.equal(s.phase, 'gameOver'); assert.equal(seen.length, 6); assert.equal(s.lesson.marks.length, 6);
    assert.ok(seconds < 56, `${seconds}`);
    for (const p of seen) { assert.equal(p.type, 'fastball'); assert.ok(Math.abs(p.x) < 0.83 && p.y > 1.5 && p.y < 3.5); assert.ok(p.duration > real.state.pitch.duration * (p.aiming ? 1.1 : 1.3)); }
  }
});
test('for the first three the circle aims itself, whatever the hand does; then the aim matters', () => {
  const away = () => [1.6, 0.6], { s, seen, events } = practise(4, good, { aim: away });
  assert.deepEqual(seen.map((p) => p.aiming), [false, false, false, true, true, true]);
  for (const p of seen.slice(0, 3)) assert.ok(Math.hypot(p.swing.dx, p.swing.dy) < 0.1);
  for (const p of seen.slice(3)) assert.ok(Math.hypot(p.swing.dx, p.swing.dy) > 1);
  assert.equal(events.filter((e) => e.type === 'contact').length, 3); assert.equal(s.lesson.marks.length, 6);
});
test('each pitch gets its own mark', () => {
  const { s } = practise(5, [0.08, -0.08, null, 0, 0, 0], { aim: at });
  assert.deepEqual(s.lesson.marks, ['late', 'early', 'take', 'good', 'good', 'good']);
});
test('a well-timed swing is always rewarded with contact', () => {
  for (let seed = 1; seed <= 25; seed++) assert.equal(practise(seed, good, { aim: at, skip: true }).events.filter((e) => e.type === 'contact').length, 6);
});
test('it is offered once, and never to someone who has played', () => {
  const from = (saved) => (k, d) => saved[k] ?? d;
  assert.equal(needsLesson(from({})), true); assert.equal(needsLesson(from({ lesson: '1' })), false); assert.equal(needsLesson(from({ hintBat: '3' })), false);
});
test('a normal game has no lesson', () => assert.equal(createGame({ seed: 1, difficulty: 'rookie' }).state.lesson, null));

test('practice swings leave the learned timing alone', () => {
  const g = createGame({ seed: 4, difficulty: 'rookie', mode: 'lesson' }), s = g.state; let done = null;
  for (let i = 0; i < 120 * 90 && s.phase !== 'gameOver'; i++) {
    if (s.phase === 'pitch' && done !== s.pitch && s.pitch.t > s.pitch.duration - 0.03) { done = s.pitch; g.input.swing('normal'); }
    g.update(1 / 120);
  }
  assert.equal(s.lesson.marks.length, 6); assert.equal(g.timing.save().length, 0);
});
