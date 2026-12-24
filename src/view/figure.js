// One jointed player. Turns a pose vector into bone matrices with two-bone IK and drives a skinned mesh. No allocation per frame.
import * as THREE from 'three';
import { B, BIND, BONES, GRIP, LEN, R, bodyGeometry, shadowBody } from './body.js';
import { lettering, playerMaterial } from './kit.js';
import { I } from './poses.js';
import { clamp, smooth } from './util.js';

const SKIN = ['#d9a17c', '#b67a54', '#7a4a30', '#54321f', '#c78f6b', '#e2b08e'];
const HAIR = ['#17110d', '#2a1a10', '#0f0c0a', '#4a3018'];
const NB = BONES.length, SIDE = Math.ceil(Math.sqrt(NB * 4) / 4) * 4;

/** Right-handed frame into o[k..k+8] (x, y, z columns): y along u, -z as near as possible to f. */
function frame(o, k, ux, uy, uz, fx, fy, fz) {
  const l0 = Math.hypot(ux, uy, uz) || 1; ux /= l0; uy /= l0; uz /= l0;
  let xx = uz * fy - uy * fz, xy = ux * fz - uz * fx, xz = uy * fx - ux * fy, l = Math.hypot(xx, xy, xz);
  if (l < 1e-5) { xx = 1; xy = 0; xz = 0; l = 1; }
  xx /= l; xy /= l; xz /= l;
  o[k] = xx; o[k + 1] = xy; o[k + 2] = xz; o[k + 3] = ux; o[k + 4] = uy; o[k + 5] = uz;
  o[k + 6] = xy * uz - xz * uy; o[k + 7] = xz * ux - xx * uz; o[k + 8] = xx * uy - xy * ux;
}
const bind = new Float32Array(NB * 12);
BONES.forEach((n, i) => { const [o, y, f] = BIND[n]; frame(bind, i * 12, ...y, ...f); bind.set(o, i * 12 + 9); });
const gloveR = new Float32Array(12); { const [o, y, f] = BIND.handR; frame(gloveR, 0, ...y, ...f); gloveR.set(o, 9); }

const v3 = () => new Float32Array(3), pair = () => [v3(), v3()];
const up = v3(), right = v3(), fwd = v3(), T = v3(), D = v3(), F = v3(), G = v3();
const sh = pair(), el = pair(), wr = pair(), hip = pair(), kn = pair(), an = pair(), pole = pair(), kpole = pair(), foot = pair(), hy2 = pair(), pm = pair();
const W = new Float32Array(NB * 12);
const col = new THREE.Color(), dark = new THREE.Color('#0d1118');

/** Two-bone reach. n receives the direction the joint bends towards. */
function ik(root, target, a, b, px, py, pz, joint, end, n) {
  let dx = target[0] - root[0], dy = target[1] - root[1], dz = target[2] - root[2];
  const d = Math.hypot(dx, dy, dz) || 1e-4, max = (a + b) * 0.995, L = d > max ? max : d < 0.4 ? 0.4 : d;
  dx /= d; dy /= d; dz /= d;
  end[0] = root[0] + dx * L; end[1] = root[1] + dy * L; end[2] = root[2] + dz * L;
  const x = (a * a - b * b + L * L) / (2 * L), h = Math.sqrt(Math.max(0, a * a - x * x)), k = px * dx + py * dy + pz * dz;
  px -= dx * k; py -= dy * k; pz -= dz * k;
  const pl = Math.hypot(px, py, pz) || 1e-4;
  n[0] = px / pl; n[1] = py / pl; n[2] = pz / pl;
  joint[0] = root[0] + dx * x + n[0] * h; joint[1] = root[1] + dy * x + n[1] * h; joint[2] = root[2] + dz * x + n[2] * h;
}

export class Figure {
  constructor(scene) {
    this.scale = this.size = this.grow = 1; this.fade = 1; this.active = false; this.kit = null; this.lod = -1; this.kind = 'field'; this.lefty = false;
    this.mat = playerMaterial(); this.u = this.mat.userData.u;
    const sk = this.skel = new THREE.Skeleton([], []);
    sk.boneMatrices = new Float32Array(SIDE * SIDE * 4);
    sk.boneTexture = new THREE.DataTexture(sk.boneMatrices, SIDE, SIDE, THREE.RGBAFormat, THREE.FloatType); sk.boneTexture.needsUpdate = true;
    sk.update = () => {}; // matrices are written straight into the texture by solve()
    this.mesh = new THREE.SkinnedMesh(bodyGeometry('field', 2), this.mat);
    this.mesh.bind(sk, new THREE.Matrix4()); this.mesh.matrixAutoUpdate = false; this.mesh.visible = false; this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 5);
    shadowBody(this.mesh); scene.add(this.mesh);
    this.hand = v3(); this.glove = v3(); this.batIn = v3(); this.batOut = v3(); // world space
    this.ground = new Float32Array(9); // pelvis and both feet, for contact shade
    this.seed = 0;
    this.drop = { t: -1, x: 0, y: 0, z: 0, az: 0, el: 0, side: 1 }; this.held = false; // the bat after he lets go of it
  }

  /** kind: 'field' | 'bat' | 'run' | 'catcher' */
  dress(team, isHome, number, kind, id, lefty) {
    const key = `${team.abbr}|${number}|${kind}|${id}|${lefty}`;
    if (this.kit === key) return;
    this.kit = key; this.kind = kind; this.drop.t = -1; this.held = false; this.lefty = lefty; this.lod = -1;
    let h = 7; for (const ch of String(id) + number) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    this.seed = (h % 97) / 97;
    const u = this.u, set = (k, c) => u.uCol.value[k].set(c), skin = SKIN[h % SKIN.length], hair = HAIR[(h >>> 3) % 4], bats = kind === 'bat';
    const jersey = isHome ? '#d9d7ce' : team.primary, pants = isHome ? '#d3d1c8' : '#8d929a', trim = isHome ? team.primary : team.secondary;
    set(R.skin, skin); set(R.jersey, jersey); set(R.pants, pants); set(R.belt, isHome ? mixDark(team.primary, 0.7) : '#15171c'); set(R.shoe, h % 3 ? '#16181d' : mixDark(team.primary, 0.7)); set(R.sole, '#8b8f94');
    set(R.under, (h >>> 4) % 3 === 0 ? mixDark(team.primary, 0.8) : skin); set(R.cap, team.primary); set(R.bill, isHome ? mixDark(team.primary, 0.75) : mixDark(team.primary, 0.85)); // no white bills: they compete with the ball
    set(R.leather, ['#8a4f26', '#5a3117', '#a86a35', '#26211f'][(h >>> 6) % 4]); set(R.lace, '#c9a26a'); set(R.wood, ['#c79a5e', '#2b2421', '#a4703c'][h % 3]); set(R.grip, '#23262c');
    set(R.hand, bats || kind === 'run' ? '#d8dad8' : skin); set(R.hair, hair); set(R.eye, '#fff'); set(R.gear, mixDark(team.primary, 0.75)); set(R.metal, '#5b6068'); set(R.cuff, mixDark(team.primary, 0.85)); set(R.buckle, '#c9ccd2');
    u.uTrim.value.set(trim); u.uTrim2.value.set(isHome ? '#e9e6da' : team.secondary); u.uWordC.value.set(isHome ? team.primary : '#eeeae0'); u.uWordO.value.set(isHome ? mixDark(team.primary, 0.5) : mixDark(team.primary, 0.35));
    u.uNumC.value.set(isHome ? team.primary : '#eeeae0'); u.uNumO.value.set(isHome ? '#f0ede2' : mixDark(team.primary, 0.35));
    const words = String(team.name ?? team.abbr).split(' ');
    u.uWord.value = lettering(words[words.length - 1], number ?? ''); u.uHelmet.value = kind === 'field' ? 0 : 1; u.uPiping.value = isHome ? 1 : 0.85; u.uSeed.value = this.seed;
    u.uDirt.value = kind === 'catcher' ? 0.8 : ((h >>> 7) % 10) / 14; u.uBeard.value = [0.12, 0.85, 0.3, 0, 0.55][(h >>> 5) % 5]; u.uSock.value = kind !== 'catcher' && (h >>> 8) % 5 < 2 ? 1 : 0; // some wear their socks high
    const g = (h >>> 9) % 5; u.uGirth.value.set([-0.02, 0, 0.014, 0.028, 0.004][g], [0, 0.015, 0.06, 0.13, 0.03][g] + (kind === 'catcher' ? 0.03 : 0));
    this.size = (kind === 'field' ? 0.945 + ((h >>> 5) % 60) / 620 : 0.965 + ((h >>> 5) % 60) / 1000) + (kind === 'catcher' ? -0.015 : 0);
  }
  /** px: height of the player on screen. fine: 0 = no cloth detail. */
  detail(px, fine, most) {
    const now = this.lod, want = px > (now === 0 ? 300 : 340) ? 0 : px > (now >= 0 && now < 2 ? 58 : 70) ? 1 : 2, lod = Math.max(want, most);
    if (lod !== now) { this.lod = lod; this.mesh.geometry = bodyGeometry(this.kind, lod, this.lefty); }
    this.u.uFine.value = fine * smooth(60, 220, px);
  }
  setFade(f) { this.fade = f; this.u.uFade.value = f; this.mesh.castShadow = f > 0.5; }
  dispose() { this.mesh.removeFromParent(); this.mat.dispose(); this.skel.boneTexture.dispose(); }
  hide() { this.active = false; this.drop.t = -1; this.held = false; this.mesh.visible = false; }

  // local canonical point / direction -> world
  wp(p, o) { const k = this.scale, lx = p[0] * this.s * k, lz = p[2] * k; o[0] = this.x + lx * this.cos - lz * this.sin; o[1] = this.y + p[1] * k; o[2] = this.z + lx * this.sin + lz * this.cos; }
  wd(x, y, z, o) { const lx = x * this.s; o[0] = lx * this.cos - z * this.sin; o[1] = y; o[2] = lx * this.sin + z * this.cos; }

  /** Places a bone. Arguments are canonical; f is where the front of the frame looks. */
  bone(i, o, ux, uy, uz, fx, fy, fz) {
    this.wd(ux, uy, uz, D); this.wd(fx, fy, fz, F);
    frame(W, i * 12, D[0], D[1], D[2], F[0], F[1], F[2]);
    this.wp(o, T); W[i * 12 + 9] = T[0]; W[i * 12 + 10] = T[1]; W[i * 12 + 11] = T[2];
  }
  /** Joint filler: halfway between two bones, so elbows, knees, hips and shoulders keep their volume. */
  half(i, a, b, at, t = 0.5) {
    const A = a * 12, C = b * 12, s = 1 - t;
    frame(W, i * 12, W[A + 3] * s + W[C + 3] * t, W[A + 4] * s + W[C + 4] * t, W[A + 5] * s + W[C + 5] * t, -(W[A + 6] * s + W[C + 6] * t), -(W[A + 7] * s + W[C + 7] * t), -(W[A + 8] * s + W[C + 8] * t));
    for (let j = 9; j < 12; j++) W[i * 12 + j] = W[at * 12 + j];
  }
  write() {
    const out = this.skel.boneMatrices, k = this.scale;
    for (let i = 0; i < NB; i++) {
      const w = i * 12, q = i * 16, b = i === B.glove && this.gloveRight ? gloveR : bind, o = b === bind ? w : 0;
      for (let r = 0; r < 3; r++) {
        const a = W[w + r] * k, c = W[w + 3 + r] * k, d = W[w + 6 + r] * k;
        const m0 = a * b[o] + c * b[o + 3] + d * b[o + 6], m1 = a * b[o + 1] + c * b[o + 4] + d * b[o + 7], m2 = a * b[o + 2] + c * b[o + 5] + d * b[o + 8];
        out[q + r] = m0; out[q + 4 + r] = m1; out[q + 8 + r] = m2; out[q + 12 + r] = W[w + 9 + r] - (m0 * b[o + 9] + m1 * b[o + 10] + m2 * b[o + 11]);
      }
      out[q + 15] = 1;
    }
    this.skel.boneTexture.needsUpdate = true;
  }

  /** Where the bat is t seconds after he lets it go: it tips over, lands and rolls to a stop. */
  fall(dt) {
    const d = this.drop, w = B.bat * 12, k = this.scale;
    if (d.t < 0) {
      const a = this.batIn, b = this.batOut, l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1, x = (b[0] - a[0]) / l, y = (b[1] - a[1]) / l, z = (b[2] - a[2]) / l;
      d.x = a[0] + x * 0.2 * k; d.y = a[1] + y * 0.2 * k; d.z = a[2] + z * 0.2 * k; d.az = Math.atan2(x, z); d.el = Math.asin(clamp(y, -1, 1)); d.side = this.s; d.t = 0;
    }
    d.t += dt;
    const floor = 0.11, vy = 1.5, T = (vy + Math.sqrt(vy * vy + 64 * Math.max(0.2, d.y - floor))) / 32, u = Math.min(1, d.t / T), after = Math.max(0, d.t - T), roll = 1 - Math.exp(-after * 3.2);
    const go = Math.min(d.t, T) * 3.4 + roll * 0.7, hop = after > 0 && after < 0.26 ? 2.6 * after - 10 * after * after : 0, el = d.el * (1 - u * u) + hop * 0.5, az = d.az + d.side * (u * 1.5 + roll * 0.5);
    const cx = d.x - d.side * go * 0.75, cz = d.z + go * 0.65, cy = Math.max(floor, d.y + vy * d.t - 16 * d.t * d.t) + Math.max(0, hop), h = Math.cos(el), dx = Math.sin(az) * h, dy = Math.sin(el), dz = Math.cos(az) * h;
    frame(W, w, dx, dy, dz, -dy * Math.sin(az), h, -dy * Math.cos(az));
    W[w + 9] = cx - dx * 1.7 * k; W[w + 10] = Math.max(floor * 0.7, cy - dy * 1.7 * k); W[w + 11] = cz - dz * 1.7 * k;
  }
  solve(v, x, y, z, facing, hand, showBat, since = 0) {
    this.active = true; this.mesh.visible = true;
    this.x = x; this.y = y; this.z = z; this.s = hand === 'L' ? -1 : 1; this.cos = Math.cos(facing); this.sin = Math.sin(facing);
    const mir = hand === 'L'; this.gloveRight = mir;
    this.scale = this.size * this.grow;
    // body axes
    const ulen = Math.hypot(Math.sin(v[I.ls]), Math.cos(v[I.lf]), Math.sin(v[I.lf]));
    up[0] = Math.sin(v[I.ls]) / ulen; up[1] = Math.cos(v[I.lf]) / ulen; up[2] = -Math.sin(v[I.lf]) / ulen;
    const cy = v[I.cy], hy = v[I.hy];
    fwd[0] = Math.sin(cy); fwd[1] = 0; fwd[2] = -Math.cos(cy);
    const dt = fwd[0] * up[0] + fwd[2] * up[2];
    fwd[0] -= up[0] * dt; fwd[1] -= up[1] * dt; fwd[2] -= up[2] * dt;
    const fl = Math.hypot(fwd[0], fwd[1], fwd[2]); fwd[0] /= fl; fwd[1] /= fl; fwd[2] /= fl;
    right[0] = fwd[1] * up[2] - fwd[2] * up[1]; right[1] = fwd[2] * up[0] - fwd[0] * up[2]; right[2] = fwd[0] * up[1] - fwd[1] * up[0];
    const hrx = Math.cos(hy), hrz = Math.sin(hy), hfx = Math.sin(hy), hfz = -Math.cos(hy), px = v[0], py = v[1], pz = v[2];

    // spine: the pelvis takes part of the lean and all of its own turn, the chest the rest
    T[0] = px; T[1] = py; T[2] = pz;
    const ux = up[0] * 0.45, uy = 0.55 + up[1] * 0.45, uz = up[2] * 0.45; // pelvis up
    G[0] = px; G[1] = py; G[2] = pz; this.bone(B.pelvis, G, ux, uy, uz, hfx, 0, hfz);
    G[0] = px + up[0] * LEN.spine; G[1] = py + up[1] * LEN.spine; G[2] = pz + up[2] * LEN.spine; this.bone(B.chest, G, up[0], up[1], up[2], fwd[0], fwd[1], fwd[2]);
    this.half(B.belly, B.pelvis, B.chest, B.pelvis);
    G[0] = px + (ux * 0.55 + up[0] * 0.45) * 0.68; G[1] = py + (uy * 0.55 + up[1] * 0.45) * 0.68; G[2] = pz + (uz * 0.55 + up[2] * 0.45) * 0.68; this.wp(G, T);
    W[B.belly * 12 + 9] = T[0]; W[B.belly * 12 + 10] = T[1]; W[B.belly * 12 + 11] = T[2];
    const ny = v[I.ny], np = v[I.np] + v[I.lf] * 0.25, sn = Math.sin(ny), cn = Math.cos(ny), sp = Math.sin(np), cp = Math.cos(np);
    G[0] = px + up[0] * 2.62 + fwd[0] * 0.1; G[1] = py + up[1] * 2.62 + fwd[1] * 0.1; G[2] = pz + up[2] * 2.62 + fwd[2] * 0.1;
    this.bone(B.head, G, sn * sp + up[0] * 0.25, cp + up[1] * 0.25, -cn * sp + up[2] * 0.25, sn * cp, -sp, -cn * cp);
    G[0] = px + up[0] * 1.92; G[1] = py + up[1] * 1.92; G[2] = pz + up[2] * 1.92; this.bone(B.neck, G, up[0], up[1], up[2], fwd[0], fwd[1], fwd[2]);
    this.half(B.neck, B.chest, B.head, B.neck);

    // legs: the ball of the foot stays where the pose put it while the heel rises
    for (let i = 0; i < 2; i++) {
      const sd = i ? -1 : 1, b = i ? I.lfx : I.rfx, tilt = i ? v[I.lft] : v[I.rft], S = (i === 0) !== mir ? 0 : 12; // S: bone block for this side
      hip[i][0] = px + hrx * 0.3 * sd; hip[i][1] = py - 0.06; hip[i][2] = pz + hrz * 0.3 * sd;
      const air = clamp(v[b + 1] * 1.8, 0, 1), yaw = hy * (i ? 0.45 + 0.55 * air : 0.9) + 0.2 * sd, sy = Math.sin(yaw), c2 = -Math.cos(yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
      const back = 0.36 * ct - 0.27 * st - 0.36, rise = 0.27 * ct + 0.36 * st;
      foot[i][0] = v[b] - sy * back; foot[i][1] = v[b + 1] + rise; foot[i][2] = v[b + 2] - c2 * back;
      const spread = Math.min(0.9, Math.abs(v[b] - px) * 0.55), kx = hfx * 0.5 + sy * 0.5 + hrx * sd * spread, kz = hfz * 0.5 + c2 * 0.5 + hrz * sd * spread;
      ik(hip[i], foot[i], LEN.thigh, LEN.shin, kx, 0.35, kz, kn[i], an[i], kpole[i]);
      const n = kpole[i], H = hip[i], K = kn[i], A = an[i];
      this.bone(B.thighR + S, H, K[0] - H[0], K[1] - H[1], K[2] - H[2], n[0], n[1], n[2]);
      this.bone(B.shinR + S, K, A[0] - K[0], A[1] - K[1], A[2] - K[2], n[0], n[1], n[2]);
      this.bone(B.footR + S, A, sy * st, ct, c2 * st, sy * ct, -st, c2 * ct);
      const t2 = tilt > 0 ? tilt * 0.15 : tilt, c3 = Math.cos(t2), s3 = Math.sin(t2);
      G[0] = A[0] + sy * ct * 0.36 - sy * st * 0.27; G[1] = A[1] - st * 0.36 - ct * 0.27; G[2] = A[2] + c2 * ct * 0.36 - c2 * st * 0.27;
      this.wp(G, T); const q = 3 + i * 3; this.ground[q] = T[0]; this.ground[q + 1] = T[1]; this.ground[q + 2] = T[2];
      this.bone(B.toeR + S, G, sy * s3, c3, c2 * s3, sy * c3, -s3, c2 * c3);
      // hip filler works on the thigh seen as hanging from an upright pelvis
      const w = (B.hipR + S) * 12, P = B.pelvis * 12, Q = (B.thighR + S) * 12;
      frame(W, w, W[Q + 3] - W[P + 3], W[Q + 4] - W[P + 4], W[Q + 5] - W[P + 5], -(W[Q + 6] + W[P + 6]), -(W[Q + 7] + W[P + 7]), -(W[Q + 8] + W[P + 8]));
      for (let j = 9; j < 12; j++) W[w + j] = W[Q + j];
      this.half(B.kneeR + S, B.thighR + S, B.shinR + S, B.shinR + S);
    }

    // arms. With a bat both fists are built around the handle; otherwise the palm turns towards the job
    const be = v[I.be], ba = v[I.ba], ce = Math.cos(be), bx = Math.sin(ba) * ce, by = Math.sin(be), bz = -Math.cos(ba) * ce, eo = v[I.eo];
    let gx = 0, gy = 0, gz = 0; // how far the hands fell short of the handle
    for (let q = 0; q < 2; q++) {
      const i = q ? 0 : 1, sd = i ? -1 : 1, b = i ? I.lhx : I.rhx, S = (i === 0) !== mir ? 0 : 12, s = sh[i], w = wr[i], y2 = hy2[i], p = pm[i]; // bottom hand first
      if (showBat) { const g = i ? 0.2 : 0.475; G[0] = v[I.lhx] + bx * g - gx; G[1] = v[I.lhy] + by * g - gy; G[2] = v[I.lhz] + bz * g - gz; } else { G[0] = v[b]; G[1] = v[b + 1]; G[2] = v[b + 2]; }
      for (let j = 0; j < 3; j++) s[j] = v[j] + up[j] * LEN.spine + right[j] * 0.68 * sd;
      // the shoulder blade follows a reaching hand
      let rx = G[0] - s[0], ry = G[1] - s[1], rz = G[2] - s[2]; const rl = Math.hypot(rx, ry, rz) || 1, give = 0.17 * smooth(1.1, 2.3, rl) / rl;
      s[0] += rx * give; s[1] += Math.max(ry, -rl * 0.25) * give; s[2] += rz * give;
      rx = G[0] - s[0]; ry = G[1] - s[1]; rz = G[2] - s[2];
      if (showBat) {
        let k = rx * bx + ry * by + rz * bz; rx -= bx * k; ry -= by * k; rz -= bz * k; const l = Math.hypot(rx, ry, rz) || 1; rx /= l; ry /= l; rz /= l;
        const cock = clamp(k * 0.55, -0.42, 0.42); // the fist tips along the handle, so the wrist does not have to take the whole angle
        y2[0] = rx; y2[1] = ry; y2[2] = rz; // palm: y x f for the right hand, with f pointing down the handle
        p[0] = -(ry * bz - rz * by) * sd; p[1] = -(rz * bx - rx * bz) * sd; p[2] = -(rx * by - ry * bx) * sd;
        y2[0] += bx * cock; y2[1] += by * cock; y2[2] += bz * cock; const m = Math.hypot(1, cock); y2[0] /= m; y2[1] /= m; y2[2] /= m;
        for (let j = 0; j < 3; j++) F[j] = G[j] - y2[j] * GRIP[1] + p[j] * GRIP[0];
      } else { const l = Math.hypot(rx, ry, rz) || 1, off = i && (this.kind === 'field' || this.kind === 'catcher') ? 0.42 : 0.24; F[0] = G[0] - (rx / l) * off; F[1] = G[1] - (ry / l) * off; F[2] = G[2] - (rz / l) * off; }
      // elbows hang down, out and a little back; the lead arm of a hitter crosses in front of the chest instead
      const lead = showBat && i, oe = lead ? 0.35 : eo, fe = lead ? 0.75 : -0.5;
      ik(s, F, LEN.upper, LEN.fore, right[0] * sd * oe + fwd[0] * fe, right[1] * sd * oe + fwd[1] * fe - 0.8, right[2] * sd * oe + fwd[2] * fe, el[i], w, pole[i]);
      if (showBat) { // swing the elbow round so the forearm meets the handle more squarely, as a real grip makes it
        const e = el[i], n = pole[i], lean = ((w[0] - e[0]) * bx + (w[1] - e[1]) * by + (w[2] - e[2]) * bz) / LEN.fore, over = lean - clamp(lean, -0.4, 0.4);
        if (over !== 0) { const q = over * (lead ? 0.7 : 0.9); ik(s, F, LEN.upper, LEN.fore, n[0] + bx * q, n[1] + by * q, n[2] + bz * q, e, w, n); }
      }
      if (showBat && i) for (let j = 0; j < 3; j++) { const m = G[j] - (w[j] + y2[j] * GRIP[1] - p[j] * GRIP[0]); if (j === 0) gx = m; else if (j === 1) gy = m; else gz = m; }
      const e = el[i], n = pole[i];
      this.bone(B.upperR + S, s, e[0] - s[0], e[1] - s[1], e[2] - s[2], n[0], n[1], n[2]);
      this.bone(B.foreR + S, e, w[0] - e[0], w[1] - e[1], w[2] - e[2], n[0], n[1], n[2]);
      if (showBat) this.bone(B.handR + S, w, y2[0], y2[1], y2[2], -bx, -by, -bz);
      else {
        let dx = w[0] - e[0], dy = w[1] - e[1], dz = w[2] - e[2]; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
        const out = (w[0] - s[0]) * fwd[0] + (w[1] - s[1]) * fwd[1] + (w[2] - s[2]) * fwd[2], k = Math.max(smooth(0.6, 1.3, out) * (i ? 1 : 0.6), smooth(-0.1, 0.5, w[1] - s[1])) * smooth(0.45, 1.0, Math.hypot(wr[0][0] - wr[1][0], wr[0][1] - wr[1][1], wr[0][2] - wr[1][2]) + (q ? 0 : 1));
        // palm p faces forward; the frame's front is y x p (left) or p x y (right)
        const ax = fwd[0] * 0.95, ay = fwd[1] * 0.95 + 0.3, az = fwd[2] * 0.95;
        const cx = -(dy * az - dz * ay) * sd, c1 = -(dz * ax - dx * az) * sd, cz = -(dx * ay - dy * ax) * sd;
        this.bone(B.handR + S, w, dx, dy, dz, n[0] * (1 - k) + cx * k, n[1] * (1 - k) + c1 * k, n[2] * (1 - k) + cz * k);
      }
      const h = (B.handR + S) * 12, u = (B.upperR + S) * 12, c = B.chest * 12, sw = (B.shoulderR + S) * 12, sg = S ? -1 : 1;
      // shoulder filler: halfway between the arm and how it would hang from the chest in the bind pose
      const bu = u, B0 = bind;
      for (let j = 0; j < 3; j++) { // chest rotation applied to the bind frame of the upper arm
        D[j] = W[c + j] * B0[bu + 3] + W[c + 3 + j] * B0[bu + 4] + W[c + 6 + j] * B0[bu + 5];
        F[j] = -(W[c + j] * B0[bu + 6] + W[c + 3 + j] * B0[bu + 7] + W[c + 6 + j] * B0[bu + 8]);
      }
      frame(W, sw, D[0] + W[u + 3], D[1] + W[u + 4], D[2] + W[u + 5], F[0] - W[u + 6], F[1] - W[u + 7], F[2] - W[u + 8]);
      for (let j = 9; j < 12; j++) W[sw + j] = W[u + j];
      this.half(B.elbowR + S, B.upperR + S, B.foreR + S, B.foreR + S); this.half(B.wristR + S, B.foreR + S, B.handR + S, B.handR + S);
      const o = i ? this.glove : this.hand, k = this.scale, along = i ? 0.55 : 0.4, pl = i ? 0.26 : 0.1;
      for (let j = 0; j < 3; j++) o[j] = W[h + 9 + j] + (W[h + 3 + j] * along - W[h + j] * sg * pl) * k; // palm is -x on the right hand, +x on the left
      if (i) for (let j = 0; j < 12; j++) W[B.glove * 12 + j] = W[h + j];
    }
    const w = B.bat * 12;
    if (showBat) {
      this.held = true; this.drop.t = -1;
      G[0] = v[I.lhx] - gx; G[1] = v[I.lhy] - gy; G[2] = v[I.lhz] - gz; this.bone(B.bat, G, bx, by, bz, by, bz + 0.01, bx);
      for (let j = 0; j < 3; j++) { this.batIn[j] = W[w + 9 + j] + W[w + 3 + j] * 1.5 * this.scale; this.batOut[j] = W[w + 9 + j] + W[w + 3 + j] * 2.75 * this.scale; }
    } else if (this.held && this.drop.t < 6) this.fall(since);
    else { for (let j = 0; j < 9; j++) W[w + j] = 0; // no bat: collapsed to a point inside the body
      for (let j = 0; j < 3; j++) W[w + 9 + j] = W[B.belly * 12 + 9 + j]; }
    this.write();
    G[0] = px; G[1] = py; G[2] = pz; this.wp(G, T); this.ground[0] = T[0]; this.ground[1] = T[1]; this.ground[2] = T[2];
    this.mesh.boundingSphere.center.set(T[0], T[1], T[2]);
  }
}
function mixDark(hex, f) { return '#' + col.set(hex).lerp(dark, 1 - f).getHexString(); }
