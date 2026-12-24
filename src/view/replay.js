// Home run replay: records every simulation step of the live pitch, then plays it back through the same players and ball
// from two new camera angles. The game itself is frozen while this runs and never knows about it.
import { cls, el } from './dom.js';
import { clamp, lerp, smooth } from './util.js';

const RATE = 120, MAX_FRAMES = 1300, MAX_ACTORS = 14, NUM = 4, FADE = 0.16, REACH = 1.6, TOUCH = 0.2; // furthest a bat gets in front of the plate; ball and barrel radius

export const REPLAY_CSS = `
.nd-replay{position:absolute;left:50%;top:1.1em;transform:translateX(-50%);display:flex;align-items:center;gap:.55em;font-size:1.35em;font-weight:800;padding:.35em .9em;opacity:0;transition:opacity .15s}
.nd-replay i{width:.6em;height:.6em;border-radius:50%;background:#ff5a4d}
.nd.replaying .nd-replay{opacity:1}.nd.replaying .nd-call,.nd.replaying .nd-card,.nd.replaying .nd-time{opacity:0!important}
.nd.tall .nd-replay{top:10.6em;left:1em;transform:none}.nd.tall .lefty~.nd-replay{left:auto;right:1em}
`;

export function createReplay(root, { players, ball, cam, fx, audio, hud, onParty }) {
  el('<div class="nd-replay nd-panel"><i></i>Replay</div>', root);
  const num = new Float32Array(MAX_FRAMES * MAX_ACTORS * NUM), who = new Array(MAX_FRAMES * MAX_ACTORS), act = new Array(MAX_FRAMES * MAX_ACTORS), role = new Array(MAX_FRAMES * MAX_ACTORS);
  const cnt = new Uint8Array(MAX_FRAMES), pos = new Float32Array(MAX_FRAMES * 3), vis = new Uint8Array(MAX_FRAMES), live = new Uint8Array(MAX_FRAMES), swings = new Array(MAX_FRAMES);
  let n = 0, meet = null, contact = -1, over = -1, info = null, lastPhase = '';
  let shots = null, shot = 0, f = 0, shown = -1, veil = 0, stage = '', stageT = 0, struck = false, clock = 0;
  const proxies = Array.from({ length: MAX_ACTORS }, () => ({ id: '', role: '', team: '', x: 0, z: 0, facing: 0, action: 'idle', actionT: 0, hand: 'R', number: 0 }));
  const fake = { phase: 'inPlay', half: 'top', userRole: 'bat', teams: null, batter: null, pitch: null, swing: null, pci: { x: 0, y: 2.5 }, landing: null, solid: true, actors: [], ball: { x: 0, y: 0, z: 0, visible: false } };

  function load(i) {
    const k = i * MAX_ACTORS;
    fake.actors.length = cnt[i];
    for (let j = 0; j < cnt[i]; j++) {
      const p = proxies[j], a = who[k + j], q = (k + j) * NUM;
      p.id = a.id; p.team = a.team; p.hand = a.hand; p.number = a.number; p.role = role[k + j]; p.action = act[k + j];
      p.x = num[q]; p.z = num[q + 1]; p.facing = num[q + 2]; p.actionT = num[q + 3];
      fake.actors[j] = p;
    }
    fake.ball.x = pos[i * 3]; fake.ball.y = pos[i * 3 + 1]; fake.ball.z = pos[i * 3 + 2]; fake.ball.visible = !!vis[i];
    fake.phase = live[i] ? 'inPlay' : 'pitch'; fake.swing = swings[i] && meet;
    if (meet) { // on an early swing the game meets the ball further out than arms can reach; ease its path onto the barrel
      const w = i <= contact ? smooth(contact - 34, contact, i) : 1 - smooth(contact, contact + 46, i); fake.ball.x += meet.dx * w; fake.ball.y += meet.dy * w; fake.ball.z += meet.dz * w;
    }
  }
  /** Feet to the right and height of the ball at frame i. */
  const at = (i, j) => pos[clamp(i, 0, n - 1) * 3 + j];
  const wide = () => (cam.camera.aspect < 1 ? 1.45 : 1);

  function plan() {
    const s0 = swings[contact];
    if (s0) { const z = clamp(s0.aimZ ?? 0, -REACH, 0.6); meet = { ...s0, aimZ: z, dx: s0.aimX - at(contact, 0), dy: s0.aimY - at(contact, 1), dz: z - at(contact, 2) }; }
    const side = fake.batter.hand === 'L' ? 1 : -1; // where the hitter stands
    const end = n - 1, cross = over > 0 ? over : end;
    const X = at(cross, 0), Z = at(cross, 2), r = Math.hypot(X, Z), ux = X / r, uz = Z / r;
    let seat = cross; // first frame at or below the slope of the outfield seats
    while (seat < end && seat < cross + 150) { const d = Math.hypot(at(seat, 0), at(seat, 2)) - r; if (d > 9 && at(seat, 1) < 13 + (d - 9) * 0.56) break; seat++; }
    shots = [
      { // the swing, low and close from in front of the plate on the open side
        from: Math.max(0, contact - 62), to: Math.min(end, contact + 34),
        speed: (i) => lerp(0.62, 0.15, smooth(contact - 40, contact - 12, i)) + 0.5 * smooth(contact + 8, contact + 26, i),
        view: (u) => cam.shot(-side * lerp(7.4, 6.4, u), lerp(2.5, 2.9, u), lerp(-7.2, -6.2, u), side * 1.5, 3.25, 0, 39 * wide()),
      },
      { // where it lands: from the outfield grass, looking up at the seats it drops into
        from: Math.max(contact + 34, cross - 62), to: Math.min(end, seat + 58), speed: () => 0.8, party: true,
        view: (u, b) => cam.shot(X * 0.64 - uz * 16, 17, Z * 0.64 + ux * 16, lerp(at(seat, 0), b.x, 0.3), lerp(at(seat, 1), b.y, 0.35) + (cam.camera.aspect < 1 ? 14 : 0), lerp(at(seat, 2), b.z, 0.3), 40 * wide()),
      },
    ].filter((s) => s.to - s.from > 20);
  }
  /** Poses the hitter at the moment of contact, unseen behind the fade, and moves the meeting point onto his bat. */
  function square() {
    if (!meet || shots[0].party) return;
    load(contact); players.beforeStep(fake.actors); ball.beforeStep(fake.ball); players.render(fake, 1, 0, 0, cam.camera, ball);
    const { on, a, b } = players.barrel;
    if (on) {
      const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], B = fake.ball, k = clamp(((B.x - a[0]) * x + (B.y - a[1]) * y + (B.z - a[2]) * z) / (x * x + y * y + z * z), 0.1, 0.85);
      meet.dx += a[0] + x * k - B.x; meet.dy += a[1] + y * k + 0.02 - B.y; meet.dz += a[2] + z * k - TOUCH - B.z;
    }
    players.clear(); ball.reset();
  }
  function begin(i) { shot = i; f = shots[i].from; shown = -1; struck = false; players.clear(); ball.reset(); fx.reset(); if (shots[i].party) { fx.fireworks(fake.teams.away.primary); audio.cheer(0.8, 3); onParty(); } }

  return {
    get active() { return stage !== ''; },
    get ready() { return !!info && contact > 0 && n > contact + 40; },
    get showing() { return stage !== '' && stage !== 'in'; },
    get veil() { return veil; },
    /** Where the shadows should be sharp. */
    aim(lighting) { if (shot === 0) lighting.aim(0, -4, 16); else lighting.aim(fake.ball.x, fake.ball.z, 62); },
    /** Before each simulation step. Only the user's own at-bats are kept. */
    record(s) {
      if (s.phase === 'pitch' && lastPhase !== 'pitch') { n = 0; meet = null; contact = over = -1; info = null; }
      lastPhase = s.phase;
      if ((s.phase !== 'pitch' && s.phase !== 'inPlay') || s.userRole !== 'bat' || n >= MAX_FRAMES) return;
      if (s.phase === 'inPlay' && contact < 0) contact = n;
      const k = n * MAX_ACTORS, m = Math.min(MAX_ACTORS, s.actors.length);
      cnt[n] = m;
      for (let j = 0; j < m; j++) {
        const a = s.actors[j], q = (k + j) * NUM;
        who[k + j] = a; act[k + j] = a.action; role[k + j] = a.role; num[q] = a.x; num[q + 1] = a.z; num[q + 2] = a.facing; num[q + 3] = a.actionT;
      }
      pos[n * 3] = s.ball.x; pos[n * 3 + 1] = s.ball.y; pos[n * 3 + 2] = s.ball.z; vis[n] = s.ball.visible ? 1 : 0; live[n] = s.phase === 'inPlay' ? 1 : 0; swings[n] = s.swing;
      n++;
    },
    /** The ball has just cleared the wall. */
    homer(hit, distance) { over = n; info = { ...hit, distance }; },
    start(s) {
      fake.teams = s.teams; fake.batter = { ...s.batter }; fake.pci = s.pci; plan();
      stage = 'in'; stageT = 0; veil = 0;
    },
    /** Cut it short. */
    stop() { if (stage && stage !== 'out') { stage = 'out'; stageT = 0; } },
    reset() { stage = ''; veil = 0; info = null; n = 0; lastPhase = ''; cls(root, 'replaying', false); },
    /** Draws one frame. Returns true once it is finished and the game may go on. */
    render(dt, uiDt) {
      stageT += uiDt;
      if (stage === 'in') { veil = Math.min(1, stageT / FADE); if (veil >= 1) { stage = 'play'; stageT = 0; begin(0); square(); cls(root, 'replaying', true); hud.hitRead(info.exitVelo, info.launchAngle, info.distance, 12); } else return false; }
      if (stage === 'out') {
        veil = Math.min(1, stageT / FADE);
        if (veil >= 1) { stage = ''; veil = 0; info = null; cls(root, 'replaying', false); hud.clearRead(); players.clear(); ball.reset(); fx.reset(); return true; }
      } else veil = Math.max(0, 1 - stageT / FADE);
      const S = shots[shot];
      let step = dt * RATE * S.speed(f);
      if (stage === 'out') step *= 0.3;
      f = Math.min(S.to, f + step);
      const i = Math.floor(f);
      if (shown < 0) { load(i); players.beforeStep(fake.actors); ball.beforeStep(fake.ball); shown = i; }
      while (shown < i) { load(shown); players.beforeStep(fake.actors); ball.beforeStep(fake.ball); shown++; load(shown); }
      clock += step / RATE;
      if (!struck && i > contact && shot === 0) { struck = true; ball.onContact(); ball.heat(0.3); fx.impact(at(contact, 0) + (meet?.dx ?? 0), at(contact, 1) + (meet?.dy ?? 0), at(contact, 2) + (meet?.dz ?? 0), 0.7, false); // drawn positions run one step behind, so this is the frame they touch
        audio.crack(0.9); audio.barrel(0.7); }
      if (shot === 1) ball.heat(1);
      const u = (f - S.from) / (S.to - S.from), alpha = f - i;
      const b = fake.ball;
      S.view(u, b);
      ball.render(fake, alpha, cam.camera, step / RATE, clock, false);
      players.render(fake, alpha, step / RATE, clock, cam.camera, ball);
      fx.swing(players.barrel, '#fff1cf', step / RATE, true);
      if (f >= S.to && stage === 'play') { if (shot + 1 < shots.length) begin(shot + 1); else this.stop(); }
      return false;
    },
  };
}
