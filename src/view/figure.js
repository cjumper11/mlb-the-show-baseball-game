// One jointed player. Turns a pose vector into instance matrices using two-bone IK. No allocation per frame.
import * as THREE from 'three';
import { jerseyNumber } from './textures.js';
import { I } from './poses.js';

const THIGH = 1.55, SHIN = 1.5, UPPER = 1.12, FORE = 1.12, SPINE = 1.78;
const SKIN = ['#e0b08c', '#c68d64', '#8d5b3c', '#6a4129', '#d29f78'];
const numGeo = new THREE.PlaneGeometry(0.82, 0.82);
const numMats = new Map();
function numberMaterial(n, fill, outline) {
  const key = `${n}|${fill}|${outline}`;
  let m = numMats.get(key);
  if (!m) { m = new THREE.MeshLambertMaterial({ map: jerseyNumber(n, fill, outline), transparent: true, alphaTest: 0.35, depthWrite: false, side: THREE.DoubleSide }); numMats.set(key, m); }
  return m;
}
export function disposeNumbers() { for (const m of numMats.values()) { m.map.dispose(); m.dispose(); } numMats.clear(); }

// scratch
const J = new Float32Array(3), up = new Float32Array(3), right = new Float32Array(3), fwd = new Float32Array(3);
const sh = [new Float32Array(3), new Float32Array(3)], el = [new Float32Array(3), new Float32Array(3)], hd = [new Float32Array(3), new Float32Array(3)];
const hip = [new Float32Array(3), new Float32Array(3)], kn = [new Float32Array(3), new Float32Array(3)], an = [new Float32Array(3), new Float32Array(3)];
const NK = new Float32Array(3), HD = new Float32Array(3), HF = new Float32Array(3);
const c1 = new Float32Array(3), t1 = new Float32Array(3), d1 = new Float32Array(3);
const col = new THREE.Color(), dark = new THREE.Color('#0d1118');

function ik(root, target, a, b, px, py, pz, joint, end) {
  let dx = target[0] - root[0], dy = target[1] - root[1], dz = target[2] - root[2];
  let d = Math.hypot(dx, dy, dz) || 1e-4;
  const max = (a + b) * 0.995, L = d > max ? max : d < 0.35 ? 0.35 : d;
  dx /= d; dy /= d; dz /= d;
  end[0] = root[0] + dx * L; end[1] = root[1] + dy * L; end[2] = root[2] + dz * L;
  const x = (a * a - b * b + L * L) / (2 * L), h = Math.sqrt(Math.max(0, a * a - x * x));
  const k = px * dx + py * dy + pz * dz;
  px -= dx * k; py -= dy * k; pz -= dz * k;
  const pl = Math.hypot(px, py, pz) || 1e-4;
  joint[0] = root[0] + dx * x + (px / pl) * h; joint[1] = root[1] + dy * x + (py / pl) * h; joint[2] = root[2] + dz * x + (pz / pl) * h;
}

export class Figure {
  constructor(pools, slot, scene) {
    this.P = pools; this.slot = slot; this.s = 1; this.cos = 1; this.sin = 0; this.x = 0; this.y = 0; this.z = 0;
    this.scale = this.size = this.grow = 1; this.fade = 1; this.lastFade = -1; this.active = false; this.kit = null;
    this.num = new THREE.Mesh(numGeo, undefined); this.num.matrixAutoUpdate = false; this.num.visible = false; this.num.frustumCulled = false; this.num.renderOrder = 2;
    scene.add(this.num);
    this.hand = new Float32Array(3); // throwing hand, world space
    this.glove = new Float32Array(3);
    this.batIn = new Float32Array(3); this.batOut = new Float32Array(3); // barrel, world space
  }

  /** kind: 'field' | 'bat' | 'run' | 'catcher' */
  dress(team, isHome, number, kind, id) {
    const key = `${team.abbr}|${number}|${kind}|${id}`;
    if (this.kit === key) return;
    this.kit = key; this.kind = kind;
    const jersey = isHome ? '#d5d3c8' : team.primary, pants = isHome ? '#cbc9be' : '#8f959f';
    const trim = isHome ? team.primary : team.secondary, cap = team.primary, bill = isHome ? mixDark(team.primary, 0.6) : team.secondary, // no white bills: they compete with the ball
      sock = isHome ? team.primary : mixDark(team.primary, 0.75);
    let h = 7; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    this.seed = (h % 97) / 97;
    const skin = SKIN[h % SKIN.length];
    const catcher = kind === 'catcher';
    this.paint('sleeve', jersey, trim); const under = h % 3 === 0 ? sock : skin; // some wear long undershirts
    this.paint('arm', under, under); this.paint('forearm', under, kind === 'bat' ? '#22262e' : skin);
    this.paint('thigh', pants, trim); this.paint('shin', catcher ? sock : pants, sock);
    this.paint('torso', catcher ? mixDark(team.primary, 0.7) : jersey, trim); this.paint('pelvis', pants, '#15181f');
    this.paint('neck', skin, skin); this.paint('head', skin, h % 4 === 1 ? '#3a2415' : '#15100d'); this.paint('cap', cap, bill); this.paint('helmet', cap, bill);
    this.paint('hand', kind === 'bat' ? '#e3e5e4' : skin, skin); this.paint('glove', ['#8a5228', '#5e3518', '#a06a35', '#2e2a2a'][h % 4], '#3b2110');
    this.paint('shoe', '#171b24', '#8b919b'); this.paint('bat', ['#c89a5c', '#2a2320', '#a8713a'][h % 3], '#1c1f26');
    this.num.material = numberMaterial(number ?? '', isHome ? team.primary : '#f1efe6', isHome ? '#f0ede2' : team.secondary);
    this.size = 0.985 + ((h >> 5) % 40) / 1000 + (catcher ? -0.01 : 0);
  }
  paint(name, main, trim) {
    const p = this.P[name];
    for (let i = 0; i < p.per; i++) {
      const k = this.slot * p.per + i;
      col.set(main).toArray(p.col.array, k * 3); col.set(trim).toArray(p.trim.array, k * 3);
    }
    p.col.needsUpdate = p.trim.needsUpdate = true;
  }
  setFade(f) {
    if (Math.abs(f - this.lastFade) < 0.01) return;
    this.lastFade = f;
    for (const n in this.P) { const p = this.P[n]; if (p.fade) { for (let i = 0; i < p.per; i++) p.fade.array[this.slot * p.per + i] = f; p.fade.needsUpdate = true; } }
  }
  hide() {
    if (!this.active) return;
    this.active = false; this.num.visible = false;
    for (const n in this.P) for (let i = 0; i < this.P[n].per; i++) this.collapse(n, i);
  }
  collapse(name, i) { const p = this.P[name], k = (this.slot * p.per + i) * 16; for (let j = 0; j < 15; j++) p.m[k + j] = 0; }

  // local canonical point / direction -> world
  wp(p, o) { const k = this.scale, lx = p[0] * this.s * k, lz = p[2] * k; o[0] = this.x + lx * this.cos - lz * this.sin; o[1] = this.y + p[1] * k; o[2] = this.z + lx * this.sin + lz * this.cos; }
  wd(p, o) { const lx = p[0] * this.s, lz = p[2]; o[0] = lx * this.cos - lz * this.sin; o[1] = p[1]; o[2] = lx * this.sin + lz * this.cos; }

  /** Matrix with +y along (ux,uy,uz) and -z as near as possible to (fx,fy,fz); both world space. */
  put(name, i, o, ux, uy, uz, fx, fy, fz, sy, sr) {
    const p = this.P[name], m = p.m, k = (this.slot * p.per + i) * 16;
    let zx = -fx, zy = -fy, zz = -fz;
    let xx = uy * zz - uz * zy, xy = uz * zx - ux * zz, xz = ux * zy - uy * zx;
    let l = Math.hypot(xx, xy, xz);
    if (l < 1e-5) { xx = 1; xy = 0; xz = 0; l = 1; }
    xx /= l; xy /= l; xz /= l;
    zx = xy * uz - xz * uy; zy = xz * ux - xx * uz; zz = xx * uy - xy * ux;
    m[k] = xx * sr; m[k + 1] = xy * sr; m[k + 2] = xz * sr; m[k + 3] = 0;
    m[k + 4] = ux * sy; m[k + 5] = uy * sy; m[k + 6] = uz * sy; m[k + 7] = 0;
    m[k + 8] = zx * sr; m[k + 9] = zy * sr; m[k + 10] = zz * sr; m[k + 11] = 0;
    m[k + 12] = o[0]; m[k + 13] = o[1]; m[k + 14] = o[2]; m[k + 15] = 1;
  }
  limb(name, i, a, b, f) {
    this.wp(a, c1); this.wp(b, t1);
    const dx = t1[0] - c1[0], dy = t1[1] - c1[1], dz = t1[2] - c1[2], l = Math.hypot(dx, dy, dz) || 1e-4;
    this.wd(f, d1);
    this.put(name, i, c1, dx / l, dy / l, dz / l, d1[0], d1[1], d1[2], l, this.scale);
  }

  solve(v, x, y, z, facing, hand, showBat) {
    this.active = true;
    this.x = x; this.y = y; this.z = z; this.s = hand === 'L' ? -1 : 1; this.cos = Math.cos(facing); this.sin = Math.sin(facing);
    const k = this.scale = this.size * this.grow;
    // frames
    const ulen = Math.hypot(Math.sin(v[I.ls]), Math.cos(v[I.lf]), Math.sin(v[I.lf]));
    up[0] = Math.sin(v[I.ls]) / ulen; up[1] = Math.cos(v[I.lf]) / ulen; up[2] = -Math.sin(v[I.lf]) / ulen;
    const cy = v[I.cy], hy = v[I.hy];
    fwd[0] = Math.sin(cy); fwd[1] = 0; fwd[2] = -Math.cos(cy);
    const dt = fwd[0] * up[0] + fwd[2] * up[2];
    fwd[0] -= up[0] * dt; fwd[1] -= up[1] * dt; fwd[2] -= up[2] * dt;
    const fl = Math.hypot(fwd[0], fwd[1], fwd[2]); fwd[0] /= fl; fwd[1] /= fl; fwd[2] /= fl;
    right[0] = fwd[1] * up[2] - fwd[2] * up[1]; right[1] = fwd[2] * up[0] - fwd[0] * up[2]; right[2] = fwd[0] * up[1] - fwd[1] * up[0];
    const hrx = Math.cos(hy), hrz = Math.sin(hy), hfx = Math.sin(hy), hfz = -Math.cos(hy);
    const px = v[0], py = v[1], pz = v[2];

    // legs
    for (let i = 0; i < 2; i++) {
      const sd = i ? -1 : 1, b = i ? I.lfx : I.rfx, tilt = i ? v[I.lft] : v[I.rft];
      hip[i][0] = px + hrx * 0.3 * sd; hip[i][1] = py - 0.06; hip[i][2] = pz + hrz * 0.3 * sd;
      J[0] = v[b]; J[1] = v[b + 1] + 0.27 + Math.max(0, tilt) * 0.42; J[2] = v[b + 2] + Math.max(0, tilt) * 0.12;
      const spread = Math.min(0.9, Math.abs(v[b] - px) * 0.55);
      ik(hip[i], J, THIGH, SHIN, hfx + hrx * sd * spread, 0.35, hfz + hrz * sd * spread, kn[i], an[i]);
      J[0] = hfx + hrx * sd * 0.2; J[1] = 0; J[2] = hfz + hrz * sd * 0.2;
      this.limb('thigh', i, hip[i], kn[i], J); this.limb('shin', i, kn[i], an[i], J);
      // shoe: pitched by heel lift, hinged at the ankle
      const ct = Math.cos(tilt), st = Math.sin(tilt), jl = Math.hypot(J[0], J[2]);
      const fx = J[0] / jl, fz = J[2] / jl;
      c1[0] = fx * st; c1[1] = ct; c1[2] = fz * st; this.wd(c1, t1);
      J[0] = fx * ct; J[1] = -st; J[2] = fz * ct; this.wd(J, d1);
      const ux = t1[0], uy = t1[1], uz = t1[2], gx = d1[0], gy = d1[1], gz = d1[2];
      c1[0] = an[i][0] - fx * st * 0.27; c1[1] = an[i][1] - ct * 0.27; c1[2] = an[i][2] - fz * st * 0.27;
      this.wp(c1, t1);
      this.put('shoe', i, t1, ux, uy, uz, gx, gy, gz, k, k);
    }

    // pelvis and torso
    J[0] = px; J[1] = py; J[2] = pz; this.wp(J, t1);
    c1[0] = up[0] * 0.5; c1[1] = 0.5 + up[1] * 0.5; c1[2] = up[2] * 0.5; const pl = Math.hypot(c1[0], c1[1], c1[2]);
    c1[0] /= pl; c1[1] /= pl; c1[2] /= pl; this.wd(c1, d1); const ux = d1[0], uy = d1[1], uz = d1[2];
    c1[0] = hfx; c1[1] = 0; c1[2] = hfz; this.wd(c1, d1);
    this.put('pelvis', 0, t1, ux, uy, uz, d1[0], d1[1], d1[2], k, k);
    J[0] = px + up[0] * 0.17; J[1] = py + 0.17; J[2] = pz + up[2] * 0.17; this.wp(J, t1);
    this.wd(up, c1); this.wd(fwd, d1);
    this.put('torso', 0, t1, c1[0], c1[1], c1[2], d1[0], d1[1], d1[2], k, k);
    // number on the back
    if (this.fade > 0.6) {
      const e = this.num.matrix.elements, bx = -d1[0], by = -d1[1], bz = -d1[2];
      J[0] = px + up[0] * 1.17 - fwd[0] * 0.455; J[1] = py + up[1] * 1.17 - fwd[1] * 0.455; J[2] = pz + up[2] * 1.17 - fwd[2] * 0.455; this.wp(J, t1);
      const ax = c1[1] * bz - c1[2] * by, ay = c1[2] * bx - c1[0] * bz, az = c1[0] * by - c1[1] * bx;
      e[0] = ax; e[1] = ay; e[2] = az; e[4] = c1[0]; e[5] = c1[1]; e[6] = c1[2]; e[8] = bx; e[9] = by; e[10] = bz; e[12] = t1[0]; e[13] = t1[1]; e[14] = t1[2];
      this.num.matrixWorld.copy(this.num.matrix); this.num.visible = true;
    } else this.num.visible = false;

    // head
    const ny = v[I.ny], np = v[I.np] + v[I.lf] * 0.25;
    J[0] = px + up[0] * 2.62 + fwd[0] * 0.1; J[1] = py + up[1] * 2.62 + 0.03; J[2] = pz + up[2] * 2.62 + fwd[2] * 0.1; this.wp(J, t1);
    c1[0] = Math.sin(ny) * Math.sin(np); c1[1] = Math.cos(np); c1[2] = -Math.cos(ny) * Math.sin(np); this.wd(c1, d1); const hx = d1[0], hyy = d1[1], hz = d1[2];
    c1[0] = Math.sin(ny) * Math.cos(np); c1[1] = -Math.sin(np); c1[2] = -Math.cos(ny) * Math.cos(np); this.wd(c1, d1);
    J[0] = px + up[0] * 1.92; J[1] = py + up[1] * 1.92; J[2] = pz + up[2] * 1.92; c1[0] = px + up[0] * 2.5 + fwd[0] * 0.08; c1[1] = py + up[1] * 2.5; c1[2] = pz + up[2] * 2.5 + fwd[2] * 0.08;
    NK.set(c1); HD.set(t1); HF.set(d1); this.limb('neck', 0, J, NK, fwd); t1.set(HD); d1.set(HF);
    this.put('head', 0, t1, hx, hyy, hz, d1[0], d1[1], d1[2], k, k);
    const helmet = this.kind !== 'field';
    this.put(helmet ? 'helmet' : 'cap', 0, t1, hx, hyy, hz, d1[0], d1[1], d1[2], k, k);
    this.collapse(helmet ? 'cap' : 'helmet', 0);

    // arms
    const be = v[I.be], ba = v[I.ba], ce = Math.cos(be), bx = Math.sin(ba) * ce, by = Math.sin(be), bz = -Math.cos(ba) * ce;
    for (let i = 0; i < 2; i++) {
      const sd = i ? -1 : 1, b = i ? I.lhx : I.rhx, eo = v[I.eo];
      for (let j = 0; j < 3; j++) sh[i][j] = v[j] + up[j] * SPINE + right[j] * 0.68 * sd;
      if (showBat) { const g = i ? 0.2 : 0.5; J[0] = v[I.lhx] + bx * g; J[1] = v[I.lhy] + by * g; J[2] = v[I.lhz] + bz * g; } else { J[0] = v[b]; J[1] = v[b + 1]; J[2] = v[b + 2]; }
      ik(sh[i], J, UPPER, FORE, right[0] * sd * eo - fwd[0] * 0.5, right[1] * sd * eo - 0.8, right[2] * sd * eo - fwd[2] * 0.5, el[i], hd[i]);
      this.limb('sleeve', i, sh[i], el[i], fwd); this.limb('arm', i, sh[i], el[i], fwd); this.limb('forearm', i, el[i], hd[i], fwd);
      this.limb('hand', i, hd[i], (J[0] = hd[i][0] * 2 - el[i][0], J[1] = hd[i][1] * 2 - el[i][1], J[2] = hd[i][2] * 2 - el[i][2], J), fwd);
      // keep hands and gloves unstretched
      const m = this.P.hand.m, q = (this.slot * 2 + i) * 16 + 4, hl = Math.hypot(m[q], m[q + 1], m[q + 2]) || 1;
      m[q] /= hl; m[q + 1] /= hl; m[q + 2] /= hl;
      if (i === 0) this.wp(hd[0], this.hand); else {
        this.wp(hd[1], this.glove);
        if (this.kind === 'field' || this.kind === 'catcher') { this.wd(fwd, d1); this.put('glove', 0, this.glove, m[q], m[q + 1], m[q + 2], d1[0], d1[1], d1[2], k, k); } else this.collapse('glove', 0);
      }
    }
    if (showBat) {
      c1[0] = bx; c1[1] = by; c1[2] = bz; this.wd(c1, d1);
      // follow the real bottom-hand position so the bat never leaves the hands
      J[0] = hd[1][0] - bx * 0.2; J[1] = hd[1][1] - by * 0.2; J[2] = hd[1][2] - bz * 0.2; this.wp(J, t1);
      for (let j = 0; j < 3; j++) { this.batIn[j] = t1[j] + d1[j] * 1.5 * k; this.batOut[j] = t1[j] + d1[j] * 2.75 * k; }
      this.put('bat', 0, t1, d1[0], d1[1], d1[2], d1[1], d1[2] + 0.01, d1[0], k, k);
    } else this.collapse('bat', 0);

    // shadow patch under the pelvis
    J[0] = px; J[1] = 0; J[2] = pz; this.wp(J, t1);
    const m = this.P.shadow.m, q = this.slot * 16, r = 6.6 * (this.fade < 0.5 ? 0 : 1);
    m[q] = r; m[q + 1] = m[q + 2] = m[q + 3] = m[q + 4] = 0; m[q + 5] = 1; m[q + 6] = m[q + 7] = m[q + 8] = m[q + 9] = 0; m[q + 10] = r; m[q + 11] = 0;
    m[q + 12] = t1[0]; m[q + 13] = y + 0.05; m[q + 14] = t1[2]; m[q + 15] = 1;
  }
}
function mixDark(hex, f) { return '#' + col.set(hex).lerp(dark, 1 - f).getHexString(); }
