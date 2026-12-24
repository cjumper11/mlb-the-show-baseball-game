import test from 'node:test';
import assert from 'node:assert/strict';
import { applyCall, walkBatter, winnerAfterHalf, isWalkOff, nextHalf, startHalf } from '../src/game/rules.js';

const make = (o = {}) => ({
  inning: 1, half: 'top', balls: 0, strikes: 0, outs: 0, bases: [null, null, null],
  teams: { away: { runs: 0, lineScore: [0] }, home: { runs: 0, lineScore: [] } }, ...o,
});

test('count: walk on ball four, strikeout on strike three, fouls never strike out', () => {
  const s = make({ balls: 3, strikes: 1 });
  assert.equal(applyCall(s, 'foul'), null); assert.equal(s.strikes, 2);
  for (let i = 0; i < 5; i++) assert.equal(applyCall(s, 'foul'), null);
  assert.equal(s.strikes, 2);
  assert.equal(applyCall({ ...s }, 'ball'), 'walk');
  assert.equal(applyCall({ ...s }, 'strike'), 'strikeout');
});

test('walks move forced runners only, for all eight base states', () => {
  const expected = { '000': 'B--', 100: 'B1-', '010': 'B2-', '001': 'B-3', 110: 'B12', 101: 'B13', '011': 'B23', 111: 'B12' };
  for (const key in expected) {
    const bases = [...key].map((c, i) => (c === '1' ? String(i + 1) : null));
    const moves = walkBatter(bases, 'B');
    assert.equal(bases.map((b) => b ?? '-').join(''), expected[key], key);
    assert.equal(moves.some((m) => m.to === 4), key === '111');
  }
});

test('game end: home lead skips the bottom, ties continue, away lead needs a full inning', () => {
  const at = (inning, half, a, h) => make({ inning, half, teams: { away: { runs: a }, home: { runs: h } } });
  assert.equal(winnerAfterHalf(at(3, 'top', 1, 2), 3), 'home');
  assert.equal(winnerAfterHalf(at(3, 'top', 2, 1), 3), null);
  assert.equal(winnerAfterHalf(at(3, 'bottom', 2, 1), 3), 'away');
  assert.equal(winnerAfterHalf(at(3, 'bottom', 2, 2), 3), null);
  assert.equal(winnerAfterHalf(at(2, 'bottom', 9, 0), 3), null);
  assert.equal(isWalkOff(at(3, 'bottom', 1, 2), 3), true);
  assert.equal(isWalkOff(at(2, 'bottom', 1, 2), 3), false);
  assert.equal(isWalkOff(at(5, 'bottom', 2, 2), 3), false);
});

test('half changes clear the bases and count and open a line score column', () => {
  const s = make({ outs: 3, balls: 2, strikes: 1, bases: ['a', null, 'b'] });
  startHalf(s); nextHalf(s);
  assert.deepEqual([s.inning, s.half, s.outs, s.balls, s.strikes], [1, 'bottom', 0, 0, 0]);
  assert.deepEqual(s.bases, [null, null, null]);
  assert.deepEqual(s.teams.home.lineScore, [0]);
  nextHalf(s);
  assert.deepEqual([s.inning, s.half], [2, 'top']);
});
