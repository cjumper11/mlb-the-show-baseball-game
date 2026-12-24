import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game/index.js';
import { createRng } from '../src/game/rng.js';
import { STEP, USER_LEAD } from '../src/game/constants.js';
import { USERS } from './autoplay.js';

export function playDerby(seed, difficulty, user, kind = 'power') {
  const game = createGame({ seed, difficulty, mode: 'derby' }), s = game.state, rng = createRng(seed * 31 + 7);
  let seen = null, plan = null, n = 0, pitches = 0;
  const events = [];
  while (s.phase !== 'gameOver' && n++ < 1800 / STEP) {
    if (s.phase === 'pitch') {
      if (seen !== s.pitch) { seen = s.pitch; pitches++; plan = user && { t: seen.duration - USER_LEAD + user.bias + rng.gauss(user.timing), x: seen.plateX + rng.gauss(user.place), y: seen.plateY + rng.gauss(user.place) }; }
      if (plan && s.pitch.t >= plan.t) { game.input.setPci(plan.x, plan.y); game.input.swing(kind); plan = null; }
    }
    game.update(STEP);
    events.push(...game.drainEvents());
    assert.equal(s.userRole, 'bat');
    assert.ok(s.bases.every((b) => !b) || s.phase === 'inPlay', 'nobody stays on base');
    assert.equal(s.actors.filter((a) => a.role === 'batter').length <= 1, true);
  }
  return { s, events, seconds: n * STEP, pitches };
}

test('a derby ends after ten outs, and its totals match its events', () => {
  for (const difficulty of ['rookie', 'veteran', 'legend']) for (let seed = 1; seed <= 6; seed++) {
    const { s, events } = playDerby(seed, difficulty, USERS.average), d = s.derby;
    assert.equal(s.phase, 'gameOver');
    assert.equal(d.outs, d.limit);
    const hr = events.filter((e) => e.type === 'derby' && e.kind === 'homer');
    assert.equal(hr.length, d.homers);
    assert.equal(Math.max(0, ...hr.map((e) => e.distance)), d.longest);
    assert.equal(events.filter((e) => e.type === 'homeRun').length, d.homers);
  }
});
test('never swinging still ends', () => {
  const { s } = playDerby(3, 'veteran', null);
  assert.equal(s.derby.outs, s.derby.limit); assert.equal(s.derby.homers, 0);
});
test('a normal game has no derby', () => { assert.equal(createGame({ seed: 1 }).state.derby, null); });
