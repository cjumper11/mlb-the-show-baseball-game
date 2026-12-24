// Full headless games: invariants on every step, then balance.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ZONE, createGame } from '../src/game/index.js';
import { STEP } from '../src/game/constants.js';
import { MAX_ACTOR_SPEED } from '../src/game/actors.js';
import { USERS, line, playGame, season } from './autoplay.js';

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

for (const difficulty of ['rookie', 'veteran', 'legend']) {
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

test('balance over full seasons', () => {
  const stats = {};
  for (const [difficulty, user, games] of [['rookie', 'novice', 100], ['rookie', 'competent', 100], ['veteran', 'competent', 300], ['legend', 'competent', 100]]) {
    const t = season({ games, difficulty, user: USERS[user], seed0: 9000 });
    checkBalance(t);
    stats[`${difficulty}/${user}`] = t;
    console.log(`# ${difficulty}/${user}: ${games} games, user wins ${(t.winRate * 100).toFixed(0)}%, ${t.minutes.toFixed(1)} sim min\n#   ${line('user', t.away)}\n#   ${line('cpu ', t.home)}`);
  }
  const vet = stats['veteran/competent'], rookie = stats['rookie/competent'], legend = stats['legend/competent'];
  const within = (v, lo, hi, name) => assert.ok(v >= lo && v <= hi, `${name} ${v.toFixed(3)} outside ${lo}-${hi}`);
  within(vet.away.avg, 0.26, 0.33, 'average'); within(vet.away.kRate, 0.15, 0.25, 'strikeouts');
  within(vet.away.hrRate, 0.025, 0.06, 'home runs'); within(vet.winRate, 0.4, 0.6, 'wins');
  assert.ok(rookie.winRate > vet.winRate + 0.12 && rookie.away.avg > vet.away.avg + 0.04);
  assert.ok(legend.winRate < vet.winRate - 0.12 && legend.away.avg < vet.away.avg - 0.03);
});
function checkBalance(t) { for (const s of ['away', 'home']) assert.ok(t[s].pa > 0 && t[s].avg < 0.6); }
