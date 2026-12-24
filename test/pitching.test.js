import test from 'node:test';
import assert from 'node:assert/strict';
import { hitterReads, setup } from '../src/game/cpu.js';
import { USERS, season } from './autoplay.js';
import { heatAt, hotZones } from '../src/game/scout.js';
import { createTeams } from '../src/game/teams.js';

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

test('pitching to a hitter\'s cold spots beats pitching to his hot ones', () => {
  const to = (sign) => (s, r) => {
    const zones = hotZones(s.batter); let best = null, top = -9;
    for (let i = 0; i < 6; i++) { const x = r.range(-0.75, 0.75), y = r.range(1.6, 3.4), v = sign * heatAt(zones, x, y); if (v > top) { top = v; best = { x, y }; } }
    return { type: ['fastball', 'curveball', 'slider', 'changeup'][Math.floor(r.next() * 4)], ...best };
  };
  const run = (sign) => season({ games: 24, difficulty: 'veteran', user: USERS.average, seed0: 300, pitchPlan: to(sign) }).home;
  const cold = run(-1), hot = run(1);
  assert.ok(cold.avg < hot.avg - 0.03, `${cold.avg} vs ${hot.avg}`); assert.ok(cold.kRate > hot.kRate);
});

test('every hitter has both hot and cold spots, mirrored by hand', () => {
  const teams = createTeams();
  for (const b of [...teams.away.batters, ...teams.home.batters]) { const f = hotZones(b).flat(); assert.ok(Math.max(...f) > 0.4 && Math.min(...f) < -0.4, b.name); }
  const b = teams.home.batters[0]; assert.deepEqual(hotZones({ ...b, hand: 'L' }), hotZones({ ...b, hand: 'R' }).map((r) => [...r].reverse()));
});
