import test from 'node:test';
import assert from 'node:assert/strict';
import { MOMENTS, createGame } from '../src/game/index.js';
import { judgeMoment } from '../src/game/moments.js';
import { USERS, playGame } from './autoplay.js';

test('every moment starts where it says', () => {
  for (const m of MOMENTS) {
    const s = createGame({ seed: 5, mode: 'moment', moment: m.id }).state;
    assert.equal(s.inning, m.inning); assert.equal(s.half, m.half); assert.equal(s.outs, m.outs);
    assert.deepEqual([s.teams.away.runs, s.teams.home.runs], m.score);
    assert.deepEqual(s.bases.map((b) => (b ? 1 : 0)), m.on);
    assert.equal(s.actors.filter((a) => a.role === 'runner').length, m.on.reduce((a, b) => a + b));
    assert.equal(new Set([...s.bases.filter(Boolean), s.batter].map((p) => p.id)).size, 1 + m.on.reduce((a, b) => a + b), 'nobody is in two places');
    for (const side of ['away', 'home']) assert.equal(s.teams[side].lineScore.reduce((a, b) => a + b, 0), s.teams[side].runs, m.id);
    assert.equal(s.userRole, m.half === 'top' ? 'bat' : 'pitch');
  }
});

test('every moment ends in a win or a loss, and the goal decides which', () => {
  for (const m of MOMENTS) {
    let won = 0;
    for (let i = 0; i < 14; i++) {
      const { state: s, ended } = playGame({ seed: 70 + i, difficulty: 'rookie', user: USERS.skilled, mode: 'moment', moment: m.id, maxSeconds: 900 });
      assert.ok(ended && typeof s.moment.won === 'boolean', m.id); if (s.moment.won) won++;
      const { away, home } = s.teams;
      if (m.goal === 'hold') assert.equal(s.moment.won, away.runs > home.runs);
      if (m.goal === 'lead') assert.equal(s.moment.won, away.runs > home.runs);
      assert.equal(s.winner, s.moment.won ? 'away' : 'home');
    }
    assert.ok(won > 0 && won < 14, `${m.id} ${won}`);
  }
});

test('a goal is judged only when it is settled', () => {
  const s = (you, them, outs) => ({ outs, teams: { away: { runs: you }, home: { runs: them } } }), none = { strikeouts: 0, homers: 0 };
  assert.equal(judgeMoment({ goal: 'hold' }, s(4, 3, 2), none), null); assert.equal(judgeMoment({ goal: 'hold' }, s(4, 4, 2), none), 'lost'); assert.equal(judgeMoment({ goal: 'hold' }, s(4, 3, 3), none), 'won');
  assert.equal(judgeMoment({ goal: 'tie' }, s(4, 4, 1), none), 'won'); assert.equal(judgeMoment({ goal: 'lead' }, s(3, 3, 3), none), 'lost');
  assert.equal(judgeMoment({ goal: 'strikeouts', need: 2 }, s(0, 0, 3), { strikeouts: 2, homers: 0 }), 'won');
});
