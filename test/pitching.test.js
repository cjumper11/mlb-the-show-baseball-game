import test from 'node:test';
import assert from 'node:assert/strict';
import { hitterReads, setup } from '../src/game/cpu.js';
import { USERS, season } from './autoplay.js';

const at = (type, mph, x, y) => ({ type, mph, x, y });
test('the hitter reads what he has just seen', () => {
  const r = hitterReads([at('fastball', 94, 0, 3), at('fastball', 94, 0, 3), at('slider', 85, 0.5, 2)]);
  assert.ok(Math.abs(r.slider - 0.4) < 1e-9 && Math.abs(r.fastball - 0.5) < 1e-9 && r.curveball === 0);
});
test('a slower pitch in another spot is set up better than the same pitch again', () => {
  const h = [at('fastball', 94, -0.5, 3.2)];
  assert.ok(setup(h, { mph: 80, plateX: 0.5, plateY: 1.6 }) > 0.9);
  assert.ok(setup(h, { mph: 94, plateX: -0.5, plateY: 3.2 }) < 0.05);
});
test('changing speed and height beats one good pitch over and over', () => {
  const run = (pitchPlan) => season({ games: 24, difficulty: 'veteran', user: USERS.average, seed0: 500, pitchPlan }).home;
  let up = false;
  const mixed = run((s) => { up = !up; if (s.balls === 3) return { type: 'fastball', x: 0.3, y: 2.6 }; return up ? { type: 'fastball', x: -0.5, y: 3.2 } : { type: 'changeup', x: 0.5, y: 1.75 }; });
  const same = run(() => ({ type: 'fastball', x: 0.6, y: 1.8 }));
  assert.ok(mixed.avg < same.avg - 0.05, `${mixed.avg} vs ${same.avg}`);
  assert.ok(mixed.kRate > same.kRate + 0.05);
});
