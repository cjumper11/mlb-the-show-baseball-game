// Checks applied to every step of full headless games. Each difficulty has its own test file so they run side by side.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ZONE } from '../src/game/index.js';
import { STEP } from '../src/game/constants.js';
import { MAX_ACTOR_SPEED } from '../src/game/actors.js';
import { USERS, playGame } from './autoplay.js';

const ACTIONS = new Set(['idle', 'ready', 'windup', 'swing', 'run', 'field', 'throw', 'catch', 'celebrate']);
const finite = (o, path, depth = 0) => {
  for (const k in o) {
    const v = o[k];
    if (typeof v === 'number') assert.ok(Number.isFinite(v), `${path}.${k} = ${v}`);
    else if (v && typeof v === 'object' && depth < 4) finite(v, `${path}.${k}`, depth + 1);
  }
};

function checker(tag) {
  let prev = new Map(), ball = null, phase = '', n = 0;
  return (s, game) => {
    n++;
    const at = `${tag} inning ${s.inning} ${s.half} ${s.phase} ${s.phaseT.toFixed(2)}`;
    assert.ok(s.balls >= 0 && s.balls <= 3 && s.strikes >= 0 && s.strikes <= 2 && s.outs >= 0 && s.outs <= 3, at);
    if (s.outs === 3) assert.ok(['inPlay', 'result', 'gameOver'].includes(s.phase), at);
    if (s.phase === 'result') assert.ok(s.lastResult, at);
    const now = new Map(), swapped = s.phase === 'halfBreak' && phase !== 'halfBreak';
    for (const a of s.actors) {
      assert.ok(!now.has(a.id), `duplicate actor ${a.id} ${at}`);
      assert.ok(ACTIONS.has(a.action) && Number.isFinite(a.x + a.z + a.facing + a.actionT), at);
      now.set(a.id, [a.x, a.z, a.facing]);
      const p = prev.get(a.id);
      if (p && !swapped) {
        const moved = Math.hypot(a.x - p[0], a.z - p[1]);
        assert.ok(moved <= MAX_ACTOR_SPEED * STEP + 1e-6, `${a.role} jumped ${moved.toFixed(2)} ft ${at}`);
        assert.ok(Math.abs(a.facing - p[2]) < 0.2, `${a.role} snapped round ${at}`);
      }
    }
    if (s.ball.visible && ball) {
      const d = Math.hypot(s.ball.x - ball.x, s.ball.y - ball.y, s.ball.z - ball.z);
      assert.ok(d < 1.7, `ball jumped ${d.toFixed(2)} ft ${at} (${game.debug.play?.time})`);
    }
    ball = s.ball.visible ? { ...s.ball } : null;
    if (n % 60 === 0 || s.phase !== phase) finite(s, 'state');
    prev = now; phase = s.phase;
  };
}

function checkTotals(s) {
  const other = { away: 'home', home: 'away' };
  const sum = (a, k) => a.reduce((t, b) => t + b[k], 0);
  for (const side of ['away', 'home']) {
    const t = s.teams[side], b = s.boxScore[side].batters, p = s.boxScore[other[side]].pitcher;
    assert.equal(t.runs, t.lineScore.reduce((x, y) => x + y, 0));
    assert.equal(sum(b, 'r'), t.runs); assert.equal(sum(b, 'h'), t.hits);
    assert.equal(p.r, t.runs); assert.equal(p.h, t.hits);
    assert.equal(p.bb, sum(b, 'bb')); assert.equal(p.k, sum(b, 'k'));
    assert.ok(sum(b, 'rbi') <= t.runs);
    assert.ok(b.every((x) => x.h <= x.ab && x.hr <= x.h && x.k <= x.ab));
    assert.equal(p.ip, `${Math.floor(p.outs / 3)}.${p.outs % 3}`);
    assert.equal(p.pitches, s.teams[other[side]].pitcher.pitchCount);
  }
  const { away, home } = s.teams;
  assert.equal(s.winner, away.runs > home.runs ? 'away' : 'home'); assert.notEqual(away.runs, home.runs);
  assert.ok(away.lineScore.length >= 3 && [0, 1].includes(away.lineScore.length - home.lineScore.length));
  assert.equal(s.boxScore.home.pitcher.outs, away.lineScore.length * 3, 'away side always gets full innings');
  if (home.lineScore.length < away.lineScore.length) { assert.equal(s.half, 'top'); assert.equal(s.winner, 'home'); }
  else if (s.winner === 'away') assert.equal(s.boxScore.away.pitcher.outs, home.lineScore.length * 3);
}

export function testInvariants(difficulty) {
  test(`invariants hold on every step: ${difficulty}`, () => {
    for (const user in USERS) for (let seed = 1; seed <= 20; seed++) {
      const tag = `${difficulty}/${user}/${seed}`;
      const order = { away: 0, home: 0 };
      let last = null;
      const g = playGame({ seed, difficulty, user: USERS[user], onStep: checker(tag), onEvent: (e, s) => {
        if (e.type === 'call' && e.call !== 'foul' && e.timing === null) {
          const inside = e.x >= ZONE.left && e.x <= ZONE.right && e.y >= ZONE.bottom && e.y <= ZONE.top;
          assert.equal(e.call, inside ? 'strike' : 'ball', tag);
          assert.ok(e.x === s.pitch.plateX && e.y === s.pitch.plateY);
        }
        if (e.type === 'pitchReleased') {
          const side = s.half === 'top' ? 'away' : 'home', slot = s.teams[side].batters.indexOf(s.batter);
          const key = `${side}${s.batter.id}${s.balls}${s.strikes}`;
          if (s.balls + s.strikes === 0 && last !== key) { assert.equal(slot, order[side] % 9, `${tag} batting order`); order[side]++; }
          last = key;
        }
      } });
      assert.ok(g.ended, `${tag} ended`);
      checkTotals(g.state);
    }
  });
}
