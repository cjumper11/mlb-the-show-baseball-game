// Camera work. Everything is a critically damped spring, stepped with real elapsed time.
import * as THREE from 'three';
import { Spring, clamp, lerp } from './util.js';
import { parkHalfWidth } from './stadium.js';

const WIDE = { x: 0, y: 4.9, z: 10.6, lx: 0, ly: 2.78, lz: 0, fov: 35 };
const HOME = { ...WIDE };
/** An upright phone sees too little either side of the plate, so step back and lean towards the hitter. side: -1 = hitter on the left. */
function frameHome(aspect, side) {
  Object.assign(HOME, WIDE);
  if (aspect >= 1.15) return;
  const z = 13.4, half = 2.75; // feet of plate plane visible either side of centre
  HOME.z = z; HOME.y = 5.3; HOME.x = HOME.lx = side * 0.55; HOME.ly = 2.05;
  HOME.fov = Math.min(56, (Math.atan(half / aspect / z) * 360) / Math.PI);
}
const MENU = { x: 0, y: 46, z: 74, lx: 0, ly: 12, lz: -170, fov: 46 };

export function createCamera(reduced) {
  const camera = new THREE.PerspectiveCamera(HOME.fov, 16 / 9, 0.5, 2200);
  const aimCam = new THREE.PerspectiveCamera(HOME.fov, 16 / 9, 0.5, 100);
  const S = { x: new Spring(), y: new Spring(), z: new Spring(), lx: new Spring(), ly: new Spring(), lz: new Spring(), fov: new Spring() };
  const keys = Object.keys(S), goal = { ...HOME };
  let mode = 'menu', menuT = 0, shake = 0, punch = 0, settled = false, playT = 0, back0 = false, fresh = false; // back0: fouled straight back, the camera stays put
  const bv = new THREE.Vector3(), bp = new THREE.Vector3(); // smoothed ball velocity, last ball position
  const was = { x: 0, z: 0 }, focus = { x: 0, z: 0 }, look = new THREE.Vector3(), ndc = new THREE.Vector3();
  const setGoal = (g) => { for (const k of keys) goal[k] = g[k]; };
  const snap = () => { for (const k of keys) S[k].snap(goal[k]); };
  function apply(sy = 0) {
    camera.position.set(S.x.x, S.y.x + sy, S.z.x);
    look.set(S.lx.x, S.ly.x + sy, S.lz.x); camera.lookAt(look);
    const fov = S.fov.x - punch;
    if (Math.abs(camera.fov - fov) > 1e-3) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
    const k = Math.min(0.9, 45 / Math.max(1, Math.hypot(S.lx.x - S.x.x, S.lz.x - S.z.x))); focus.x = S.lx.x + (S.x.x - S.lx.x) * k * 0.35; focus.z = S.lz.x + (S.z.x - S.lz.x) * k * 0.35;
  }
  let side = 1;
  function setHome() {
    frameHome(aimCam.aspect, side);
    aimCam.fov = HOME.fov; aimCam.updateProjectionMatrix();
    aimCam.position.set(HOME.x, HOME.y, HOME.z); aimCam.lookAt(HOME.lx, HOME.ly, HOME.lz); aimCam.updateMatrixWorld();
    if (mode === 'home') { setGoal(HOME); settled = false; }
  }
  setHome();
  setGoal(MENU); snap(); apply();

  return {
    camera,
    /** Ground point being watched, for things that follow the view. */
    get focus() { return focus; },
    get mode() { return mode; },
    get atPlate() { return mode === 'home' && Math.abs(S.z.x - HOME.z) < 2.5 && Math.abs(S.y.x - HOME.y) < 2; },
    resize(aspect) { camera.aspect = aimCam.aspect = aspect; camera.updateProjectionMatrix(); setHome(); },
    menu() { mode = 'menu'; setGoal(MENU); snap(); apply(); },
    home(cut) { mode = 'home'; setGoal(HOME); if (cut) { snap(); apply(); } settled = false; },
    /** Follow the hitter around the bases after a home run, from inside the diamond. */
    trot() { mode = 'trot'; fresh = true; },
    /** Fixed shot, placed outright every frame by the replay. */
    shot(x, y, z, lx, ly, lz, fov) { mode = 'shot'; punch = shake = 0; settled = false; Object.assign(goal, { x, y, z, lx, ly, lz, fov }); snap(); apply(); },
    get distanceHome() { return Math.hypot(S.x.x - HOME.x, S.y.x - HOME.y, S.z.x - HOME.z); },
    contact(strength, zoom = 0) { if (!reduced) { shake = strength; punch = zoom; } },
    /** Pointer (normalised device coordinates) to the plate plane, always from the settled view, so aim has no lag. */
    toPlate(nx, ny, out) {
      ndc.set(nx, ny, 0.5).unproject(aimCam).sub(aimCam.position);
      const t = -aimCam.position.z / ndc.z;
      out.x = aimCam.position.x + ndc.x * t; out.y = aimCam.position.y + ndc.y * t;
      return out;
    },
    /** state may be null (menu). near = nearest fielder position or null. */
    update(dt, state, ball, near, homer, hold, hitter) {
      let w = 5, wl = 0;
      punch = punch < 0.01 || mode === 'home' && state?.phase !== 'inPlay' ? 0 : punch * Math.exp(-dt * 9);
      if (mode === 'menu') {
        menuT += reduced ? 0 : dt;
        goal.x = Math.sin(menuT * 0.07) * 34; goal.y = MENU.y + Math.sin(menuT * 0.05) * 5; goal.lx = -goal.x * 0.5; w = 2;
      } else {
        const phase = state.phase, at = state.batter?.hand === 'R' ? -1 : 1;
        if (at !== side && phase !== 'pitch' && phase !== 'inPlay') { side = at; setHome(); }
        if (phase === 'inPlay') {
          if (mode !== 'play') { mode = 'play'; playT = 0; back0 = false; bv.set(0, 0, 0); bp.set(ball.x, ball.y, ball.z); }
          playT += dt;
          w = reduced ? 2.6 : 5.2 - 1.6 * clamp(playT / 1.2, 0, 1); // quick off the bat, then calmer
          wl = Math.max(w, 13 - playT * 11); // tilt and zoom react before the camera travels
          if (ball.visible && dt > 0) {
            const jump = Math.hypot(ball.x - bp.x, ball.y - bp.y, ball.z - bp.z), k = 1 - Math.exp(-12 * dt);
            if (jump < 12) { bv.x += ((ball.x - bp.x) / dt - bv.x) * k; bv.y += ((ball.y - bp.y) / dt - bv.y) * k; bv.z += ((ball.z - bp.z) / dt - bv.z) * k; }
            bp.set(ball.x, ball.y, ball.z);
          }
          if (playT < 0.5 && ball.z > 6) back0 = true; else if (back0 && playT > 0.6 && ball.landing.active) back0 = false, fresh = false; // a pop-up someone may catch
          if (back0) { setGoal(HOME); goal.y += 1; goal.ly += 3.4; goal.fov = 44; w = wl = 4; } else if (ball.visible) {
            const L = ball.landing;
            // look between the ball, where it will come down and the fielder going for it
            let fx = ball.x + (bv.x * 0.9) / wl, fz = ball.z + (bv.z * 0.9) / wl;
            if (L.active) { fx = lerp(fx, L.x, 0.18); fz = lerp(fz, L.z, 0.18); }
            if (near) { fx = lerp(fx, near.x, 0.18); fz = lerp(fz, near.z, 0.18); }
            // travel behind the ball, leading it only when it is thrown back towards the lens
            const depth = Math.max(0, -ball.z), high = clamp(ball.y, 0, 130), lead = (1.9 / w) * Math.max(0, bv.z);
            goal.x = fx * 0.62; goal.y = 15 + depth * 0.045 + high * 0.28;
            goal.z = Math.min(ball.z + lead + 50 + depth * 0.07 + high * (homer ? 0.8 : 0.66), 42);
            goal.z = Math.max(goal.z, homer ? -150 : -270); // never through the wall
            const side = parkHalfWidth(goal.z) - 16; goal.x = clamp(goal.x, -side, side); // stay out of the seats
            goal.lx = fx; goal.ly = 1 + high * 0.62 + clamp(bv.y, 0, 80) * 0.05; goal.lz = Math.min(fz - 4, goal.z - 30); goal.fov = camera.aspect < 1 ? 64 : 46;
          }
          settled = false;
        } else if (mode === 'trot' && phase === 'result') {
          w = 7;
          if (hitter) {
            const run = fresh || dt <= 0 ? 0 : 2 / w / dt, vx = clamp((hitter.x - was.x) * run, -9, 9), vz = clamp((hitter.z - was.z) * run, -9, 9); // springs trail a moving man by this much
            was.x = hitter.x; was.z = hitter.z;
            const dx = -hitter.x, dz = -70 - hitter.z, d = Math.hypot(dx, dz) || 1;
            goal.x = hitter.x + (dx / d) * 21; goal.y = 5.4; goal.z = hitter.z + (dz / d) * 21; goal.lx = hitter.x; goal.ly = 3.7; goal.lz = hitter.z; goal.x += vx; goal.z += vz; goal.lx += vx; goal.lz += vz; goal.fov = camera.aspect < 1 ? 58 : 34;
            if (fresh) { fresh = false; snap(); }
          }
        } else if (phase === 'result' || phase === 'halfBreak' || phase === 'gameOver') {
          w = 3; // hold on the end of the play
        } else if (hold) w = 3; else {
          if (mode !== 'home') this.home(reduced); // index.js dissolves when the camera is far away
          if (phase === 'pitch') { if (!settled) { snap(); settled = true; } } else w = phase === 'windup' ? 14 : 6.2;
        }
      }
      if (!settled) for (const k of keys) S[k].step(goal[k], k === 'x' || k === 'y' || k === 'z' ? w : wl || w, dt);
      let sy = 0;
      if (shake > 0.001 && mode === 'play') { shake *= Math.exp(-dt * 13); sy = Math.sin(playT * 95) * shake; } else shake = 0;
      // last line of defence: if the ball is about to leave frame, turn towards it
      if (mode === 'play' && !back0 && ball.visible && dt > 0 && ball.z < S.z.x - 12) {
        apply();
        ndc.set(ball.x, ball.y, ball.z).project(camera);
        const ex = Math.max(0, Math.abs(ndc.x) - 0.72) * Math.sign(ndc.x), ey = Math.max(0, Math.abs(ndc.y) - 0.68) * Math.sign(ndc.y);
        if (ndc.z < 1 && (ex || ey)) {
          const d = camera.position.distanceTo(look.set(ball.x, ball.y, ball.z)), k = 1 - Math.exp(-13 * dt), th = Math.tan(camera.fov * Math.PI / 360) * d;
          S.lx.x += clamp(ex, -1, 1) * th * camera.aspect * k; S.ly.x += clamp(ey, -1, 1) * th * k;
        }
      }
      apply(sy);
    },
  };
}
