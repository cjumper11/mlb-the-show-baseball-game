// Keeps one Figure per game actor: interpolation, action blending, run cycle, fades.
import * as THREE from 'three';
import { Figure } from './figure.js';
import { disposeLettering } from './kit.js';
import { bodyGeometry, buildStep, isBuilt } from './body.js';
import { softDot } from './textures.js';
import { I, N, actionPose, aimSwing, loadPose, runLayer, swingMood } from './poses.js';
import { clamp, damp, lerp, smooth, wrapAngle } from './util.js';
import { moundHeight } from './field.js';

const MAX = 16, STEP = 1 / 120, SNAP2 = 3 * 3, BOX_X = 3.1;
const BLEND = { swing: 0.05, windup: 0.18, throw: 0.09, catch: 0.12, field: 0.16, celebrate: 0.3, run: 0.16 };

class Rec {
  constructor(fig) {
    this.fig = fig;
    this.shown = new Float32Array(N); this.from = new Float32Array(N); this.want = new Float32Array(N);
    this.reset();
  }
  reset() {
    this.fresh = true; this.action = ''; this.role = ''; this.lastT = 0; this.blend = 1; this.dur = 0.15; this.phase = 0; this.runW = 0; this.speed = 0;
    this.face = 0; this.fadeIn = 1; this.track = this.up = 0; this.load = 0; this.seen = 0; this.px = this.pz = this.pt = 0; this.wx = this.wz = 0; this.kindOf = ''; this.took = false;
  }
}

export function createPlayers(scene) {
  const free = [], recs = new Map();
  for (let i = 0; i < MAX; i++) free.push(new Rec(new Figure(scene)));
  // contact shade: a wide patch under the hips and a tight one under each foot, so nobody floats even without shadow maps
  const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: softDot('0,0,0'), transparent: true, depthWrite: false, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -10 }), MAX * 3);
  shade.frustumCulled = false; shade.renderOrder = 1; shade.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(shade);
  const sm = shade.instanceMatrix.array; let sn = 0;
  function patch(x, y, z, r) { const q = sn++ * 16; sm.fill(0, q, q + 16); sm[q] = r; sm[q + 5] = 1; sm[q + 10] = r; sm[q + 12] = x; sm[q + 13] = y; sm[q + 14] = z; sm[q + 15] = 1; }
  function flush() { shade.count = sn; shade.instanceMatrix.needsUpdate = true; }
  const opts = { fine: 1, most: 0, height: 720, real: true }; // set by the quality level
  let frame = 0;
  const held = { on: false, x: 0, y: 0, z: 0 }; // where the fielder with the ball is holding it
  const release = (id, r) => { r.fig.hide(); recs.delete(id); free.push(r); };

  return {
    recs,
    /** Barrel of the bat being swung right now, for the trail. */
    barrel: { on: false, t: 0, a: null, b: null },
    jam: 0,
    opts,
    /** Builds every shape needed to start, a part at a time, yielding the share done. */
    * prepare() {
      const jobs = [...(opts.most ? [] : [['bat', 0]]), ['field', 2], ['bat', 2], ['catcher', 2], ['run', 2], ['fan', 2], ['fanCap', 2], ['bat', 1], ['field', 1], ['catcher', 1], ['run', 1]];
      for (let i = 0; i < jobs.length; i++) { while (!buildStep(...jobs[i])) yield (i + 0.5) / jobs.length; if (jobs[i][0] !== 'fan' && jobs[i][0] !== 'fanCap') bodyGeometry(jobs[i][0], jobs[i][1], true); yield (i + 1) / jobs.length; }
    },
    /** One slice of the close-up hitter, who takes longest and only appears on High; true when done. Call only when a short hitch does not matter. */
    warm() { return opts.most > 0 || isBuilt('bat', 0) || buildStep('bat', 0); },
    clear() { for (const [id, r] of recs) release(id, r); sn = 0; flush(); },
    dispose: disposeLettering,
    beforeStep(actors) {
      for (let i = 0; i < actors.length; i++) {
        const a = actors[i], r = recs.get(a.id);
        if (r) { r.px = a.x; r.pz = a.z; r.pt = a.actionT; r.pa = a.action; }
      }
    },
    /** dt is game time covered by this frame; still = paused */
    render(state, alpha, dt, clock, camera, ball) {
      frame++; sn = 0;
      const cam = camera.position, zoom = (6.3 * opts.height) / (2 * Math.tan((camera.fov * Math.PI) / 360));
      const actors = state.actors;
      held.on = false; this.barrel.on = false;
      for (let i = 0; i < actors.length; i++) {
        const a = actors[i];
        let r = recs.get(a.id);
        if (!r) {
          if (!free.length) continue;
          r = free.pop(); r.reset(); recs.set(a.id, r);
          r.px = a.x; r.pz = a.z; r.pt = a.actionT; r.face = a.facing; r.pa = a.action;
        }
        r.seen = frame;
        const role = a.role, justHit = role === 'runner' && r.kindOf === 'bat' && r.num === a.number && (state.phase === 'inPlay' || state.phase === 'result'); // same man until the play is over, so the bat he drops stays put
        const kind = role === 'batter' || justHit ? 'bat' : role === 'runner' ? 'run' : role === 'C' ? 'catcher' : 'field';
        if (r.kindOf !== kind || r.num !== a.number) { r.kindOf = kind; r.num = a.number; r.fig.dress(state.teams[a.team], a.team === 'home', a.number, kind, a.id, a.hand === 'L'); }

        // position, snapping when the game relocates someone
        let dx = a.x - r.px, dz = a.z - r.pz;
        const jump = dx * dx + dz * dz > SNAP2 * 0.02;
        if (jump) { r.px = a.x; r.pz = a.z; dx = dz = 0; r.runW = 0; }
        let x = lerp(r.px, a.x, alpha), z = lerp(r.pz, a.z, alpha);
        const mx = x - r.wx, mz = z - r.wz;
        if (r.fresh || jump || mx * mx + mz * mz > 100) { r.fadeIn = 0; r.fresh = true; r.face = a.facing; }
        r.wx = x; r.wz = z;
        const moved = r.fresh ? 0 : Math.hypot(mx, mz), v = Math.hypot(dx, dz) / STEP;
        r.speed = damp(r.speed, v, 16, dt);

        // facing: batters square up to the plate whatever way the game points them
        let face = a.facing;
        const atPlate = role === 'batter' && a.action !== 'run' && r.speed < 4 && Math.abs(a.x) < 6 && Math.abs(a.z) < 6;
        if (atPlate) face = a.hand === 'L' ? -Math.PI / 2 : Math.PI / 2;
        r.face = r.fresh ? face : r.face + wrapAngle(face - r.face) * (1 - Math.exp(-14 * dt));
        if (atPlate && Math.abs(a.x) < BOX_X) x = a.hand === 'L' ? BOX_X : -BOX_X;

        // action time and cross-fade
        const same = r.action === a.action && r.role === role;
        const t = a.action === r.pa && a.actionT >= r.pt ? lerp(r.pt, a.actionT, alpha) : a.actionT;
        if (!same || (a.actionT + 0.05 < r.lastT)) {
          r.from.set(r.shown); r.blend = r.fresh ? 1 : 0; r.dur = BLEND[a.action] ?? 0.24; r.action = a.action; r.role = role;
        }
        r.lastT = a.actionT;
        r.blend = Math.min(1, r.blend + dt / r.dur);
        actionPose(r.want, role, a.action, t, clock, r.fig.seed);
        const w = r.want;

        if (a.action === 'swing' && role === 'batter') {
          const user = state.userRole === 'bat', p = state.pitch;
          const sw = state.swing, tx = sw ? sw.aimX : p ? p.plateX : state.pci.x, ty = sw ? sw.aimY : p ? p.plateY : state.pci.y;
          if (sw) { r.err = user ? sw.err : sw.err * 1.5; }
          const ex = tx - x, ez = (sw?.aimZ ?? 0) - z, c = Math.cos(r.face), s = Math.sin(r.face);
          aimSwing(w, t, (ex * c + ez * s) * (a.hand === 'L' ? -1 : 1), ty, -ex * s + ez * c);
          swingMood(w, t, r.err ?? 0, this.jam);
          this.barrel.on = t < 0.42; this.barrel.t = t; this.barrel.a = r.fig.batIn; this.barrel.b = r.fig.batOut;
        } else if (a.action !== 'windup') {
          const goal = smooth(2, 9, r.speed);
          r.runW = damp(r.runW, goal, 14, dt);
          if (r.runW > 0.01) {
            // backpedal and shuffle reverse the cycle when moving away from the facing
            const dir = mx * Math.sin(r.face) - mz * Math.cos(r.face) < -0.2 * moved ? -1 : 1;
            const stride = clamp(r.speed * 0.085, 0.35, 1.75) * 4.4;
            r.phase = (r.phase + (dir * moved * Math.PI * 2) / stride) % (Math.PI * 2);
            const busy = (a.action === 'throw' || a.action === 'catch' || a.action === 'field' || a.action === 'celebrate');
            runLayer(w, r.phase, r.speed, busy ? r.runW * 0.85 : r.runW, !busy);
          }
        }

        // the batter gathers himself while the pitch is on its way
        r.load = damp(r.load, role === 'batter' && a.action !== 'swing' && ((state.phase === 'windup' && state.phaseT > 0.62) || (state.phase === 'pitch' && ball.visible && ball.z < 0)) ? 1 : 0, state.phase === 'windup' ? 5.5 : 8, dt); // he starts back as the pitcher comes forward
        if (r.load > 0.01 && a.action !== 'swing' && a.action !== 'run') loadPose(w, r.load, state.phase === 'pitch' ? smooth(-52, -27, ball.z) : 0); // the stride lands by where the ball can be seen to be

        // gloves follow a ball that is close enough to play
        let wantTrack = 0;
        if (kind !== 'bat' && kind !== 'run' && ball.visible && state.phase !== 'pitch' && state.phase !== 'windup' && a.action !== 'throw') {
          const bx = ball.x - x, bz = ball.z - z, d = Math.hypot(bx, bz);
          if (d < 7 && ball.y < 10 && (a.action === 'catch' || a.action === 'field' || a.action === 'run')) {
            wantTrack = smooth(7, 3.5, d);
            const c = Math.cos(r.face), s = Math.sin(r.face), k = r.track, sg = a.hand === 'L' ? -1 : 1;
            const by = r.took ? Math.min(ball.y, 3.1) : ball.y, fz = r.took ? Math.min(-bx * s + bz * c, -1.1) : -bx * s + bz * c; // once he has it, the glove comes up to his belt and no further
            w[I.lhx] = lerp(w[I.lhx], (bx * c + bz * s) * sg, k); w[I.lhy] = lerp(w[I.lhy], by - 0.1, k); w[I.lhz] = lerp(w[I.lhz], fz, k);
            const low = k * smooth(3, 0.8, by);
            w[1] = lerp(w[1], 2.0, low); w[I.lf] = lerp(w[I.lf], 0.95, low);
            r.up = r.took ? Math.min(1, r.up + dt / 0.22) : 0;
            if (r.up > 0) { const u = r.up * r.up * (3 - 2 * r.up); w[1] = lerp(w[1], 2.75, u); w[I.lf] = lerp(w[I.lf], 0.3, u); w[I.rhx] = lerp(w[I.rhx], w[I.lhx] + 0.35, u); w[I.rhy] = lerp(w[I.rhy], w[I.lhy], u); w[I.rhz] = lerp(w[I.rhz], w[I.lhz], u); } // he rises as he gathers it, bare hand over the ball
          }
        }
        r.track = damp(r.track, wantTrack, 18, dt);

        const b = r.blend < 1 ? r.blend * r.blend * (3 - 2 * r.blend) : 1;
        if (b < 1) for (let j = 0; j < N; j++) r.shown[j] = r.from[j] + (w[j] - r.from[j]) * b; else r.shown.set(w);

        // keep the pitch view clear: anyone between the lens and the plate dissolves
        r.fadeIn = state.solid ? 1 : Math.min(1, r.fadeIn + dt / 0.22);
        let fade = r.fadeIn;
        // distant fielders are drawn slightly larger so they stay readable
        r.fig.grow = 1 + 0.32 * smooth(80, 270, Math.hypot(cam.x - x, cam.z - z));
        if (kind !== 'bat' && !state.solid) fade *= smooth(kind === 'run' ? 5 : 9, kind === 'run' ? 9 : 17, Math.hypot(cam.x - x, cam.y - 3, cam.z - z));
        r.fig.setFade(fade);
        if (fade < 0.02) r.fig.hide();
        else {
          r.fig.detail((zoom * r.fig.grow) / Math.hypot(cam.x - x, cam.y - 3, cam.z - z), opts.fine, kind === 'bat' && isBuilt('bat', 0) ? opts.most : 1);
          r.fig.solve(r.shown, x, moundHeight(x, z), z, r.face, a.hand, role === 'batter' && a.action !== 'run' && a.action !== 'celebrate', dt);
          if (fade > 0.5) {
            const g = r.fig.ground, k = r.fig.scale; patch(g[0], moundHeight(g[0], g[2]) + 0.045, g[2], (opts.real ? 4.2 : 6) * k);
            for (let j = 3; j < 9; j += 3) { const lift = g[j + 1] - moundHeight(g[j], g[j + 2]); if (lift < 0.7) patch(g[j], moundHeight(g[j], g[j + 2]) + 0.05, g[j + 2] + 0.1, (1.5 - lift) * k); }
          }
        }
        // ball in possession: moving with a defender at chest height
        if ((state.phase === 'inPlay' || state.phase === 'result') && ball.visible && fade > 0.1 && (kind === 'field' || kind === 'catcher')) {
          const own = a.action === 'throw' && t < 0.29; // wound up to throw, so the ball is his until the release
          const q0 = r.fig.glove, gap = Math.hypot(ball.x - x, ball.z - z);
          r.took = a.action === 'field' && gap < 3.2 && (r.took || ball.y < 4 && Math.hypot(ball.x - q0[0], ball.y - q0[1], ball.z - q0[2]) < 1.15); // scooped: it stays in the glove as he comes up
          const near = Math.abs(ball.x - x) + Math.abs(ball.z - z) < (own ? 4 : 2.6) && ball.y > (own ? 0 : 0.8) && ball.y < 7;
          if (r.took || near && (own || Math.abs(ball.sx - dx) + Math.abs(ball.sy) + Math.abs(ball.sz - dz) < 0.16)) {
            const q = a.action === 'throw' && t > 0.07 ? r.fig.hand : r.fig.glove;
            held.on = true; held.x = q[0]; held.y = q[1]; held.z = q[2];
          }
        }
        r.fresh = false;
      }
      for (const [id, r] of recs) if (r.seen !== frame) release(id, r);
      flush();
      return held;
    },
  };
}
