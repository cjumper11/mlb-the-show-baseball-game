import test from 'node:test';
import assert from 'node:assert/strict';
import { advice, createReport } from '../src/view/report.js';

test('the final card gives one honest timing tip', () => {
  assert.match(advice([5]), /Swing at more strikes/);
  assert.match(advice([40, 50, 45, 20]), /1 of 4 swings on time.*43 ms late/);
  assert.match(advice([-40, -50, -45, -60]), /early, so wait/);
  assert.match(advice([2, -5, 8, 4, 90]), /4 of 5 swings on time/);
  assert.match(advice([-60, 60, -70, 70]), /equally/);
});

test('the report counts fair contact, hits and missed pitches only', () => {
  const r = createReport((id) => id), s = { swing: { err: 0.01 }, difficulty: 'rookie', teams: { away: { runs: 7 }, home: { runs: 1 } } };
  const n = (e, bats) => r.note(e, s, bats);
  n({ type: 'swing' }, true); n({ type: 'contact', exitVelo: 110 }, true); n({ type: 'hitResult', kind: 'foul' }, true);
  n({ type: 'swing' }, true); n({ type: 'contact', exitVelo: 99 }, true); n({ type: 'hitResult', kind: 'hit', distance: 401 }, true);
  n({ type: 'pitchReleased', pitchType: 'slider' }, false); n({ type: 'swing' }, false); n({ type: 'whiff' }, false);
  const html = r.html(s);
  assert.deepEqual(r.swings().map((w) => w.hit), [false, true]);
  assert.match(html, /99 mph, 401 ft/); assert.match(html, /slider, 1 miss</); assert.match(html, /ready for Veteran/);
  r.reset(); assert.equal(r.swings().length, 0);
});
