// Anatomy and uniform, described as blended shapes on a skeleton and meshed once at start-up.
// Bind pose: standing, arms 40 degrees below horizontal, facing -z, feet as units. Right side is +x.
import * as THREE from 'three';
import { scenery } from './util.js';
import { blob, both, cap, dist, mesh, mirror, union, weights } from './sdf.js';

export const BONES = ['pelvis', 'belly', 'chest', 'neck', 'head',
  ...['R', 'L'].flatMap((s) => ['shoulder', 'upper', 'elbow', 'fore', 'wrist', 'hand', 'hip', 'thigh', 'knee', 'shin', 'foot', 'toe'].map((b) => b + s)), 'bat', 'glove'];
export const B = Object.fromEntries(BONES.map((n, i) => [n, i]));
/** Surface kinds; the player material looks colour and finish up by these numbers. */
export const R = { skin: 0, jersey: 1, pants: 2, belt: 3, shoe: 4, sole: 5, under: 6, cap: 7, bill: 8, leather: 9, lace: 10, wood: 11, grip: 12, hand: 13, hair: 14, eye: 15, gear: 16, metal: 17, cuff: 18, buckle: 19 };

export const LEN = { thigh: 1.55, shin: 1.5, upper: 1.06, fore: 0.92, spine: 1.78 };
const ca = Math.cos(0.698), sa = Math.sin(0.698), lean = 0.105;
const at = (o, d, t) => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
const ARM = [ca, -sa, 0], LEG = [Math.sin(lean), -Math.cos(lean), 0];
const Pv = [0, 3.12, 0], S = [0.68, 4.9, 0], E = at(S, ARM, LEN.upper), W = at(E, ARM, LEN.fore);
const H = [0.3, 3.06, 0], K = at(H, LEG, LEN.thigh), A = at(K, LEG, LEN.shin), HEAD = [0, 5.74, -0.1];
export const SOLE = A[1] - 0.27;
/** Bind frames: origin, bone direction, and the direction the frame's back faces (see frame() in figure.js). */
export const BIND = {
  pelvis: [Pv, [0, 1, 0], [0, 0, -1]], belly: [[0, 3.8, 0], [0, 1, 0], [0, 0, -1]], chest: [[0, 4.9, 0], [0, 1, 0], [0, 0, -1]],
  neck: [[0, 5.04, 0], [0, 1, 0], [0, 0, -1]], head: [HEAD, [0, 1, 0], [0, 0, -1]],
  shoulderR: [S, ARM, [0, 0, 1]], upperR: [S, ARM, [0, 0, 1]], elbowR: [E, ARM, [0, 0, 1]], foreR: [E, ARM, [0, 0, 1]], wristR: [W, ARM, [0, 0, 1]], handR: [W, ARM, [0, 0, 1]],
  hipR: [H, LEG, [0, 0, -1]], thighR: [H, LEG, [0, 0, -1]], kneeR: [K, LEG, [0, 0, -1]], shinR: [K, LEG, [0, 0, -1]], footR: [A, [0, 1, 0], [0, 0, -1]], toeR: [[A[0], SOLE, -0.36], [0, 1, 0], [0, 0, -1]],
  bat: [[0, 0, 0], [0, 1, 0], [0, 0, -1]], glove: [W, ARM, [0, 0, 1]],
};
for (const k in BIND) if (k.endsWith('R')) BIND[k.slice(0, -1) + 'L'] = BIND[k].map((v) => [-v[0], v[1], v[2]]);
BIND.glove = BIND.handL;

// hand space -> bind space. Right hand: +y along the fingers, palm towards -x, thumb towards +z.
const HX = [sa, ca, 0], HZ = [0, 0, -1];
const hp = (x, y, z) => [W[0] + HX[0] * x + ARM[0] * y, W[1] + HX[1] * x + ARM[1] * y, HZ[2] * z];
const hd = (x, y, z) => [HEAD[0] + x, HEAD[1] + y, HEAD[2] + z];
const ft = (x, y, z) => [A[0] + x, SOLE + y, z];

// cloth: ridges that run across a direction, broken up so no two look alike
const rnd = scenery(3), TAB = Float32Array.from({ length: 4096 }, rnd), hash = (i, j, k) => TAB[(i * 73 + j * 397 + k * 1031) & 4095];
function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); x -= i; y -= j; z -= k;
  x = x * x * (3 - 2 * x); y = y * y * (3 - 2 * y); z = z * z * (3 - 2 * z);
  const l = (a, b, t) => a + (b - a) * t, r = (jj, kk) => l(hash(i, jj, kk), hash(i + 1, jj, kk), x);
  return l(l(r(j, k), r(j + 1, k), y), l(r(j, k + 1), r(j + 1, k + 1), y), z);
}
const ridge = (x, y, z, dx, dy, dz, f) => { const w = noise(x * 1.7 + 7, y * 1.7, z * 1.7) * 6; const s = 0.5 + 0.5 * Math.sin((x * dx + y * dy + z * dz) * f + w); return s * s * s * (0.35 + 0.95 * noise(x * 2.1, y * 2.1 + 5, z * 2.1)); };
const bump = (v, c, w) => { const t = (v - c) / w; return t > -1 && t < 1 ? (1 - t * t) ** 2 : 0; };

// ---- body under and inside the uniform
const armSkin = both(
  cap('shoulderR', S, at(S, ARM, 0.12), 0.16, 0.17), cap('upperR', at(S, ARM, 0.2), at(S, ARM, 0.9), 0.17, 0.142, { bulge: 0.022 }),
  blob('elbowR', at(E, [0, 0, 1], 0.012), 0.138), cap('foreR', at(E, ARM, 0.12), at(E, ARM, 0.78), 0.146, 0.094, { bulge: 0.026, sq: [1, 1, 1.08] }), cap('wristR', at(E, ARM, 0.8), at(W, ARM, 0.05), 0.09, 0.088, { sq: [0.9, 0.9, 1.16] }));
const palm = [cap('handR', hp(0, 0.04, 0), hp(-0.005, 0.24, 0), 0.075, 0.082, { sq: [0.85, 0.85, 1.75], k: 0.05 }), cap('handR', hp(-0.03, 0.08, 0.08), hp(-0.045, 0.17, 0.115), 0.05, 0.045, { k: 0.05 })];
const digit = (r, pts, k = 0.022) => pts.slice(1).map((p, i) => cap('handR', hp(...pts[i]), hp(...p), r * (1 - i * 0.07), r * (1 - (i + 1) * 0.07), { k }));
const openHand = [...palm, ...[[0.105, 0], [0.037, 0.03], [-0.033, 0.018], [-0.098, -0.045]].flatMap(([z, l]) =>
  digit(0.036, [[0.012, 0.28, z], [-0.02, 0.43 + l * 0.5, z * 1.03], [-0.075, 0.53 + l, z * 0.98], [-0.135, 0.585 + l, z * 0.94]])), ...digit(0.041, [[-0.02, 0.1, 0.09], [-0.05, 0.23, 0.185], [-0.08, 0.35, 0.2]])];
const fist = [...palm, ...[0.105, 0.035, -0.035, -0.103].flatMap((z, i) => digit(0.043 - (i === 3 ? 0.004 : 0), [[0.012, 0.27, z], [-0.055, 0.405, z], [-0.165, 0.4, z * 0.98], [-0.205, 0.31, z * 0.96], [-0.15, 0.255, z * 0.95]])),
  ...digit(0.045, [[-0.03, 0.08, 0.09], [-0.1, 0.16, 0.16], [-0.18, 0.235, 0.155], [-0.215, 0.32, 0.12]])];
/** Where the handle sits in the fist, hand space of the right hand. */
export const GRIP = [-0.118, 0.32];

const head = [
  blob('head', hd(0, 0.1, 0.045), 0.3, { sq: [0.9, 0.98, 1.1] }), blob('head', hd(0, -0.09, -0.09), 0.25, { sq: [0.86, 1.08, 0.86], k: 0.12 }),
  ...both(cap('head', hd(0.162, -0.165, -0.02), hd(0.045, -0.312, -0.215), 0.072, 0.058, { k: 0.11 }), blob('head', hd(0.145, -0.075, -0.2), 0.072, { k: 0.09 })),
  blob('head', hd(0, -0.322, -0.24), 0.05, { k: 0.08 }), cap('head', hd(-0.13, 0.052, -0.262), hd(0.13, 0.052, -0.262), 0.042, 0.042, { k: 0.06 }),
  cap('head', hd(0, 0.02, -0.292), hd(0, -0.105, -0.372), 0.026, 0.04, { k: 0.045 }), ...both(blob('head', hd(0.04, -0.118, -0.33), 0.028, { k: 0.03 })),
  blob('head', hd(0, -0.2, -0.215), 0.088, { sq: [1.1, 0.9, 0.95], k: 0.08 }), cap('head', hd(-0.044, -0.194, -0.288), hd(0.044, -0.194, -0.288), 0.011, 0.011, { k: 0.04 }), cap('head', hd(-0.03, -0.226, -0.284), hd(0.03, -0.226, -0.284), 0.014, 0.014, { k: 0.04 }),
  ...both(blob('head', hd(0.107, -0.016, -0.345), 0.05, { cut: true, k: 0.06, sq: [1.1, 0.62, 1] }), blob('head', hd(0.268, -0.02, 0.05), 0.09, { sq: [0.34, 1.05, 0.66], k: 0.03 }), blob('head', hd(0.3, -0.015, 0.03), 0.045, { sq: [0.5, 1, 0.7], cut: true, k: 0.02 })),
  cap('neck', [0, 4.98, 0.06], [0, 5.5, -0.03], 0.205, 0.163, { sq: [1, 1, 1.05], k: 0.1 }),
];
const eyes = both(blob('head', hd(0.107, -0.016, -0.246), 0.05));
const hair = [blob('head', hd(0, 0.1, 0.055), 0.312, { sq: [0.915, 0.99, 1.1] })];

// ---- uniform
const torso = [
  cap('belly', [0, 3.34, -0.01], [0, 3.86, -0.01], 0.555, 0.54, { sq: [1, 1, 0.74], bulge: 0.015, k: 0.16 }), cap('chest', [0, 4.1, -0.01], [0, 4.42, -0.015], 0.575, 0.63, { sq: [1, 0.86, 0.68], k: 0.2 }),
  cap('chest', [-0.4, 4.86, 0.03], [0.4, 4.86, 0.03], 0.245, 0.245, { k: 0.18 }), cap('chest', [-0.2, 5.03, 0.07], [0.2, 5.03, 0.07], 0.225, 0.225, { k: 0.2 }), cap('chest', [-0.09, 5.12, 0.1], [0.09, 5.12, 0.1], 0.2, 0.2, { k: 0.18 }),
  ...both(blob('chest', [0.27, 4.62, -0.22], 0.225, { k: 0.18 }), blob('chest', [0.3, 4.58, 0.2], 0.24, { k: 0.18 })),
];
const sleeves = both(cap('shoulderR', at(S, [-1, 0.1, 0], 0.05), at(S, ARM, 0.1), 0.228, 0.236, { k: 0.17 }), cap('upperR', at(S, ARM, 0.2), at(S, ARM, 0.9), 0.234, 0.226, { k: 0.12 }));
const jersey = [...torso, ...sleeves, cap('pelvis', [0, 3.1, 0], [0, 3.3, 0], 0.56, 0.56, { sq: [1, 1, 0.76] })];
function jerseyFold(x, y, z) {
  const ax = Math.abs(x), armpit = Math.hypot(ax - 0.62, y - 4.55, z * 0.8), arm = (ax - S[0]) * ca - (y - S[1]) * sa;
  let d = 0.03 * bump(y, 3.66, 0.5) * ridge(x, y, z, 0.5 * Math.sign(x), 3.4, 0.5, 5.6) * (ax < 0.75 ? 1 : 0); // cloth bloused over the belt
  d += 0.024 * Math.max(0, 1 - armpit / 0.75) * ridge(x, y, z, 2 * Math.sign(x), 3.4, 1.5, 7);
  d += 0.02 * bump(arm, 0.62, 0.5) * ridge(ax, y, z, ca * 3, -sa * 3, 1.8, 6.4) * (ax > 0.75 ? 1 : 0);
  return d + 0.014 * bump(y, 4.3, 0.75) * ridge(x, y, z, 3 * Math.sign(x), 1.1, 1, 5);
}
const legs = both(
  blob('hipR', [0.3, 3.0, 0.02], 0.315, { k: 0.15 }), cap('thighR', at(H, LEG, 0.2), at(H, LEG, 1.35), 0.33, 0.232, { bulge: 0.012, sq: [0.98, 1, 1.1], k: 0.12 }),
  blob('kneeR', at(K, [0, 0, -1], 0.012), 0.212, { k: 0.1 }), cap('shinR', at(K, LEG, 0.15), at(K, LEG, 1.28), 0.205, 0.172, { bulge: 0.02, k: 0.1 }), cap('shinR', at(K, [0.01, -1, 0.09], 0.4), at(K, [0.02, -1, 0.05], 0.85), 0.165, 0.14, { k: 0.12 }));
const seat = [cap('pelvis', [0, 3.0, 0], [0, 3.32, 0], 0.55, 0.545, { sq: [1, 1, 0.76], k: 0.16 }), ...both(blob('pelvis', [0.2, 2.95, 0.2], 0.3, { k: 0.16 }))];
const pants = [...seat, ...legs];
function pantsFold(x, y, z) {
  const ax = Math.abs(x), t = (H[1] - y);
  let d = 0.03 * bump(t, 1.55, 0.42) * ridge(ax, y, z, 0.6, 4, z > 0 ? 2.2 : -1.2, 6.5);           // behind and around the knee
  d += 0.028 * bump(t, 0.05, 0.62) * ridge(ax, y, z, 3.2, 2.6, 1, 5.4) * (z < 0.1 ? 1 : 0.6);          // from the crotch across the thigh
  d += 0.032 * bump(t, 2.82, 0.42) * ridge(ax, y, z, 0.4, 5, 0.8, 8.5);                                // stacked on the shoe
  return d + 0.016 * bump(t, 0.85, 0.7) * ridge(ax, y, z, 1.6, 1.4, 0.6, 4) + 0.01 * (noise(ax * 3, y * 2, z * 3) - 0.5);
}
const shoe = both(
  cap('footR', ft(0, 0.12, 0.17), ft(0, 0.13, -0.05), 0.128, 0.135, { sq: [0.86, 0.95, 1], k: 0.07 }), cap('footR', ft(0, 0.22, 0.09), ft(0, 0.32, 0.03), 0.125, 0.125, { sq: [0.92, 1, 1.1], k: 0.08 }),
  cap('footR', ft(0, 0.2, 0), ft(-0.01, 0.12, -0.36), 0.12, 0.105, { sq: [1.05, 0.95, 1], k: 0.1 }), cap('toeR', ft(-0.01, 0.1, -0.4), ft(-0.02, 0.085, -0.62), 0.128, 0.105, { sq: [1.08, 0.75, 1], k: 0.1 }));
const sole = both(cap('footR', ft(0, 0.03, 0.17), ft(0, 0.03, -0.1), 0.125, 0.11, { sq: [0.95, 0.3, 1], k: 0.06 }), cap('toeR', ft(0, 0.03, -0.3), ft(-0.02, 0.03, -0.6), 0.145, 0.12, { sq: [1, 0.3, 1.1], k: 0.08 }));
const cleats = both(...[[0.06, 0.2], [-0.06, 0.2], [0.09, -0.3], [-0.09, -0.32], [0.08, -0.55], [-0.09, -0.55], [0, -0.66]].map(([x, z]) => cap(z < -0.25 ? 'toeR' : 'footR', ft(x, 0.02, z), ft(x, -0.03, z), 0.024, 0.014, { k: 0.01 })));

const T2f = (a, b) => Math.max(a, b) + Math.max(0.012 - Math.abs(a - b), 0) ** 2 / 0.048;
const crownClip = (x, y, z, d) => T2f(d, HEAD[1] + 0.085 + (z - HEAD[2]) * 0.1 - y);
const crown = [blob('head', hd(0, 0.115, 0.03), 0.335, { sq: [0.9, 0.99, 1.08] })];
const shellR = 0.375, shell = [blob('head', hd(0, 0.085, 0.045), shellR, { sq: [0.93, 1.0, 1.1] }), ...both(blob('head', hd(0.3, -0.1, 0.02), 0.17, { sq: [0.4, 1.12, 1.15], k: 0.12 }))];
const inner = [blob('head', hd(0, 0.085, 0.045), shellR - 0.045, { sq: [0.93, 1.0, 1.1] }), ...both(blob('head', hd(0.262, -0.12, 0.02), 0.16, { sq: [0.4, 1.12, 1.15], k: 0.1 }))];
const helmetClip = (x, y, z, d) => {
  const h = z - HEAD[2], v = y - HEAD[1], edge = h < -0.16 ? 0.1 : h < 0.02 ? 0.1 - 0.36 * Math.min(1, (h + 0.16) / 0.07) : -0.26 + 0.2 * Math.min(1, Math.max(0, h - 0.16) / 0.16);
  const ear = 0.035 - Math.hypot(v + 0.05, h - 0.05);
  return T2f(T2f(d, -union(inner, x, y, z)), Math.max(edge - v, ear));
};
// glove on the left hand: heel, padded palm, four stalls, thumb and a web between
const gl = (x, y, z) => { const p = hp(x, y, z); return [-p[0], p[1], p[2]]; };
const G = (a, b, ra, rb, o) => cap('glove', gl(...a), gl(...b), ra, rb, { k: 0.05, ...o });
const mitt = [
  G([0.035, 0.05, -0.02], [0.0, 0.38, -0.02], 0.13, 0.17, { sq: [0.95, 0.95, 1.7], k: 0.08 }),
  ...[[0.13, 0.0], [0.03, 0.05], [-0.075, 0.03], [-0.18, -0.05]].flatMap(([z, l]) => [G([0.03, 0.4, z], [-0.02, 0.72 + l, z * 1.22], 0.082, 0.072, { k: 0.035 }), G([-0.02, 0.72 + l, z * 1.22], [-0.13, 0.94 + l, z * 1.2], 0.072, 0.056, { k: 0.035 })]),
  G([-0.05, 0.12, 0.2], [-0.12, 0.42, 0.4], 0.1, 0.086), G([-0.12, 0.42, 0.4], [-0.21, 0.66, 0.4], 0.086, 0.06),
  G([-0.115, 0.4, 0.27], [-0.2, 0.74, 0.3], 0.055, 0.045, { sq: [0.6, 0.8, 2], k: 0.03 }),
  G([-0.21, 0.34, 0.03], [-0.25, 0.44, 0.06], 0.19, 0.17, { cut: true, k: 0.07, sq: [0.9, 1.25, 1.25] }),
];
const mittLace = [G([-0.17, 0.69, 0.18], [-0.225, 0.69, 0.42], 0.016, 0.016), G([-0.15, 0.6, 0.18], [-0.2, 0.6, 0.42], 0.016, 0.016), G([-0.14, 0.52, 0.2], [-0.17, 0.52, 0.4], 0.016, 0.016),
  ...[0.13, 0.03, -0.075].map((z) => G([-0.02, 0.72, z * 1.22], [-0.02, 0.73, (z - 0.1) * 1.22], 0.02, 0.02))];

// catcher's gear
const protector = [...torso.map((p) => ({ ...p, ra: p.ra + 0.085, rb: p.rb + 0.085 })), cap('pelvis', [0, 3.05, 0], [0, 3.36, 0], 0.625, 0.63, { sq: [1, 1, 0.77], k: 0.12 })];
const plate = [...both(cap('shinR', at(K, [0.05, -1, -0.5], 0.1), at(K, [0.105, -1, -0.12], 1.3), 0.17, 0.12, { sq: [1.15, 1, 0.8], k: 0.08 }), blob('kneeR', at(K, [0, 0, -1], 0.13), 0.185, { sq: [1.05, 1.1, 0.7], k: 0.08 }), cap('footR', ft(0, 0.36, -0.12), ft(0, 0.26, -0.24), 0.11, 0.1, { sq: [1, 1, 0.6], k: 0.06 }))];

/** Everything a player can wear. cell = [near, mid, far] mesh spacing in feet; 0 leaves the part out. */
// rounded intersection: cloth and leather edges have thickness, and rounding keeps cut edges clean
const T2 = (a, b, k) => Math.max(a, b) + Math.max(k - Math.abs(a - b), 0) ** 2 / (4 * k);
const soft = (k) => (...v) => v.reduce((a, b) => T2(a, b, k));
const T = soft(0.03), Tf = soft(0.012);
const jerseyClip = (x, y, z, d) => {
    const arm = (Math.abs(x) - S[0]) * ca - (y - S[1]) * sa;
    return T(d - jerseyFold(x, y, z) * Math.min(1, Math.max(0, (y - 3.36) * 5)) + 0.085 * bump(y, 3.33, 0.17), 3.3 - y, arm - 0.84 + 0.03 * Math.sin(z * 9), y < 4.8 ? -1 : 0.222 - Math.hypot(x, (z - 0.005) * 0.92)); // open neck, cuffs
  };
const PARTS = {
  jersey: { region: R.jersey, sharp: 11, cell: [0.047, 0.08, 0.17], prims: jersey, clip: jerseyClip },
  top: { region: R.jersey, sharp: 11, cell: [0.047, 0.068, 0.17], prims: jersey, clip: jerseyClip }, // the hitter's, finer at the cuffs and belt
  pants: { region: R.pants, sharp: 11, cell: [0.045, 0.08, 0.17], prims: pants, clip: (x, y, z, d) => T(d - pantsFold(x, y, z) * Math.min(1, Math.max(0, (3.2 - y) * 5)) + 0.03 * bump(y, 3.36, 0.14), y - 3.36, A[1] + 0.1 - y - (z > 0 ? 0.05 : 0)) },
  collar: { region: R.cuff, sharp: 9, cell: [0.026, 0.036, 0], prims: [cap('chest', [0, 4.9, 0.005], [0, 5.3, 0.005], 0.285, 0.258, { sq: [1, 1, 1.08] })], clip: (x, y, z, d) => Tf(d, 4.88 - y + 0.9 * Math.max(0, Math.abs(x) - 0.12), y - 5.17 - z * 0.42, 0.2 - Math.hypot(x, (z - 0.005) * 0.92)) },
  arms: { region: R.under, sharp: 14, cell: [0.034, 0.065, 0.13], prims: armSkin, clip: (x, y, z, d) => T(d, 0.55 - ((Math.abs(x) - S[0]) * ca - (y - S[1]) * sa)) },
  openR: { region: R.hand, sharp: 14, cell: [0.017, 0.03, 0.085], prims: openHand }, openL: { region: R.hand, sharp: 14, cell: [0.017, 0.03, 0.085], prims: openHand.map(mirror) },
  fists: { region: R.hand, sharp: 14, cell: [0.015, 0.03, 0.085], prims: both(...fist) },
  head: { region: R.skin, sharp: 14, cell: [0.02, 0.034, 0.1], prims: head, clip: (x, y, z, d) => T(d, 4.95 - y) },
  face: { region: R.skin, sharp: 14, cell: [0.02, 0.026, 0.1], prims: head, clip: (x, y, z, d) => T(d, 4.95 - y) }, // the hitter's head, seen close up in the replay
  eyes: { region: R.eye, sharp: 14, cell: [0.014, 0.022, 0], prims: eyes },
  hair: { region: R.hair, sharp: 14, cell: [0.026, 0.06, 0], prims: hair, clip: (x, y, z, d) => { const h = z - HEAD[2], v = y - HEAD[1]; return Tf(d + 0.004 * noise(x * 60, y * 25, z * 60), (h < 0.03 ? 0.05 : h < 0.12 ? -0.02 : -0.2) - v, -0.1 - h); } },
  mop: { region: R.hair, sharp: 14, cell: [0.03, 0.045, 0.1], prims: hair, clip: (x, y, z, d) => { const h = z - HEAD[2], v = y - HEAD[1]; return Tf(d - 0.012, (h < -0.12 ? 0.17 : h < 0.03 ? 0.05 : -0.24) - v); } },
  shoes: { region: R.shoe, sharp: 14, cell: [0.026, 0.05, 0.11], prims: shoe, clip: (x, y, z, d) => T(d, SOLE + 0.03 - y) },
  soles: { region: R.sole, sharp: 14, cell: [0.022, 0.045, 0], prims: [...sole, ...cleats] },
  crown: { region: R.cap, sharp: 14, cell: [0.026, 0.032, 0.11], prims: crown, clip: crownClip },
  helmet: { region: R.cap, sharp: 14, cell: [0.0165, 0.024, 0.06], prims: shell, clip: helmetClip },
  glove: { region: R.leather, sharp: 14, cell: [0.024, 0.05, 0.1], prims: mitt }, laces: { region: R.lace, sharp: 14, cell: [0.012, 0.022, 0], prims: mittLace },
  protector: { region: R.gear, sharp: 11, cell: [0.045, 0.08, 0.17], prims: protector, clip: (x, y, z, d) => T(d - 0.05, z - 0.02, 3.16 - y + 0.5 * x * x, y - 5.02, 0.24 - Math.hypot(x, (y - 5.1) * 0.8)) },
  guards: { region: R.gear, sharp: 12, cell: [0.032, 0.06, 0.13], prims: plate },
};
const KIT = {
  fan: ['jersey', 'pants', 'arms', 'openR', 'openL', 'head', 'mop', 'shoes'], fanCap: ['jersey', 'pants', 'arms', 'openR', 'openL', 'head', 'hair', 'crown', 'shoes'], // spectators
  bat: ['top', 'pants', 'collar', 'arms', 'fists', 'face', 'eyes', 'hair', 'shoes', 'soles', 'helmet'],
  field: ['jersey', 'pants', 'collar', 'arms', 'openR', 'head', 'eyes', 'hair', 'shoes', 'soles', 'crown', 'glove', 'laces'],
  catcher: ['jersey', 'pants', 'arms', 'openR', 'head', 'eyes', 'shoes', 'soles', 'helmet', 'glove', 'laces', 'protector', 'guards'],
  run: ['jersey', 'pants', 'collar', 'arms', 'openR', 'openL', 'head', 'eyes', 'hair', 'shoes', 'soles', 'helmet'],
};

// ---- hand-built parts: bill, bat, mask, buckle
function hard(g, region, bone, m) {
  g = g.index ? g : g; if (m) g.applyMatrix4(m);
  const p = g.attributes.position, n = g.attributes.normal, idx = g.index ? [...g.index.array] : Array.from({ length: p.count }, (_, i) => i);
  return { pos: [...p.array], nor: [...n.array], idx, region, bone };
}
/** droop: how far the sides of the bill curve down. */
function brim(w, d, y, z, seg, droop = 1.05) {
  const g = new THREE.BoxGeometry(2, 0.03, 1, seg, 1, 6), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i), t = 0.5 - p.getZ(i), a = u * 1.45, edge = 1 - Math.abs(u) ** 3 * 0.22; // t: 0 at the crown, 1 at the tip
    const x = Math.sin(a) * w * (0.99 - 0.06 * t), zz = -Math.cos(a) * 0.11 * (1 - t) - (t * d * Math.cos(a * 0.92) + 0.1) * edge;
    p.setXYZ(i, HEAD[0] + x, HEAD[1] + y + p.getY(i) * (1 - 0.45 * t) - droop * x * x - 0.045 * t, HEAD[2] + z + zz);
  }
  g.computeVertexNormals();
  return g;
}
const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const tube = (pts, r, seg) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...hd(...p)))), seg, r, 5);
// padded edge of the helmet: across the forehead and down in front of the ears
const RIM = Array.from({ length: 13 }, (_, i) => { const a = -1.28 + (i / 12) * 2.56, s = Math.abs(a); return [Math.sin(a) * 0.344, s > 1.05 ? 0.114 - (s - 1.05) * 0.7 : 0.114, 0.045 - Math.cos(a) * 0.408]; });
function extras(kind, lod) {
  const out = [], seg = [24, 12, 6][lod], round = [28, 14, 7][lod];
  if (kind !== 'fan' && kind !== 'fanCap') out.push(hard(lathe([[0.57, 3.255], [0.596, 3.268], [0.598, 3.408], [0.57, 3.422]], [40, 26, 10][lod]).scale(1, 1, 0.77), R.belt, 'pelvis'));
  if (kind === 'field' || kind === 'fanCap') out.push(hard(brim(0.285, 0.34, 0.1, -0.2, seg), R.bill, 'head'));
  else if (kind === 'bat' || kind === 'run') { out.push(hard(brim(0.345, 0.25, 0.128, -0.235, seg, 0.55), R.bill, 'head')); if (lod < 2) out.push(hard(tube(RIM, 0.03, lod ? 16 : 32), R.bill, 'head')); }
  if (kind === 'field' && lod < 2) out.push(hard(new THREE.SphereGeometry(0.026, 8, 5).scale(1, 0.6, 1).translate(...hd(0, 0.449, 0.03)), R.bill, 'head'));
  if (lod < 2 && kind !== 'catcher') out.push(hard(new THREE.BoxGeometry(0.15, 0.115, 0.03).translate(0, 3.338, -0.466), R.buckle, 'pelvis'));
  if (kind === 'bat') {
    const p = [[0, 0], [0.06, 0.002], [0.084, 0.018], [0.086, 0.045], [0.07, 0.07], [0.045, 0.11], [0.0395, 0.2], [0.039, 0.6], [0.043, 0.95], [0.055, 1.25], [0.076, 1.55], [0.095, 1.85], [0.1045, 2.15], [0.1075, 2.45], [0.105, 2.66], [0.092, 2.745], [0.07, 2.772], [0.045, 2.755], [0, 2.735]];
    out.push(hard(lathe(p, round), R.wood, 'bat'), hard(lathe([[0.0425, 0.1], [0.046, 0.13], [0.0455, 0.78], [0.041, 0.8]], round), R.grip, 'bat'));
  }
  if (kind === 'catcher' && lod < 2) {
    const c = lod ? 8 : 16;
    for (const y of [0.05, -0.08, -0.2, -0.32]) out.push(hard(tube([[-0.3, y, -0.1], [-0.24, y, -0.36], [0, y - 0.01, -0.47], [0.24, y, -0.36], [0.3, y, -0.1]], 0.014, c), R.metal, 'head'));
    for (const x of [-0.1, 0.1]) out.push(hard(tube([[x, 0.2, -0.34], [x * 1.2, 0, -0.45], [x * 1.2, -0.2, -0.45], [x * 0.9, -0.38, -0.32]], 0.014, c), R.metal, 'head'));
    out.push(hard(tube([[-0.29, 0.1, -0.12], [-0.25, 0.17, -0.3], [0, 0.2, -0.41], [0.25, 0.17, -0.3], [0.29, 0.1, -0.12], [0.27, -0.2, -0.1], [0.12, -0.4, -0.25], [0, -0.42, -0.3], [-0.12, -0.4, -0.25], [-0.27, -0.2, -0.1], [-0.29, 0.1, -0.12]], 0.022, c * 3), R.metal, 'head'));
  }
  return out;
}

// ---- occlusion baked from the whole figure, so armpits, crotch and the shade of a bill stay dark
const solid = [...torso, ...sleeves, ...pants, ...armSkin, ...head.filter((p) => !p.cut), ...shoe].map((p) => ({ ...p, k: 0.04 }));
const OG = 0.1, O0 = [-3.1, -0.6, -1.3], ON = [63, 73, 27];
let field = null;
function depth(x, y, z) { // distance to the whole figure, from a grid sampled once
  if (!field) {
    field = new Float32Array(ON[0] * ON[1] * ON[2]).fill(1);
    for (const p of solid) { // each shape only touches the cells around it
      const r = Math.max(p.ra, p.rb) + Math.abs(p.g) + 0.6, S = [[p.ax, p.bx / p.sx, p.sx], [p.ay, p.by / p.sy, p.sy], [p.az, p.bz / p.sz, p.sz]].map(([a, d, s], i) => [Math.max(0, Math.floor((Math.min(a, a + d) - r / s - O0[i]) / OG)), Math.min(ON[i] - 1, Math.ceil((Math.max(a, a + d) + r / s - O0[i]) / OG))]);
      for (let k = S[2][0]; k <= S[2][1]; k++) for (let j = S[1][0]; j <= S[1][1]; j++) for (let i = S[0][0]; i <= S[0][1]; i++) {
        const q = i + ON[0] * (j + ON[1] * k), d = dist(p, O0[0] + i * OG, O0[1] + j * OG, O0[2] + k * OG); if (d < field[q]) field[q] = d;
      }
    }
  }
  x = Math.min(ON[0] - 1.01, Math.max(0, (x - O0[0]) / OG)); y = Math.min(ON[1] - 1.01, Math.max(0, (y - O0[1]) / OG)); z = Math.min(ON[2] - 1.01, Math.max(0, (z - O0[2]) / OG));
  const i = x | 0, j = y | 0, k = z | 0, u = x - i, v = y - j, w = z - k, q = i + ON[0] * (j + ON[1] * k), a = ON[0], b = ON[0] * ON[1], F = field;
  const l = (m, n, t) => m + (n - m) * t;
  return l(l(l(F[q], F[q + 1], u), l(F[q + a], F[q + a + 1], u), v), l(l(F[q + b], F[q + b + 1], u), l(F[q + a + b], F[q + a + b + 1], u), v), w);
}
function occlusion(x, y, z, nx, ny, nz) {
  let o = 0;
  for (const [h, w] of [[0.07, 1.6], [0.2, 1.05], [0.42, 0.55]]) o += Math.max(0, h - Math.max(depth(x + nx * h, y + ny * h, z + nz * h), -h)) * w;
  return Math.max(0.12, 1 - o);
}

const cache = new Map(), pieces = new Map();
function piece(name, lod) {
  const key = name + lod;
  if (pieces.has(key)) return pieces.get(key);
  const p = PARTS[name], cell = p.cell[lod];
  let out = null;
  if (cell) {
    const m = mesh(p, cell), n = m.pos.length / 3, w = new Float32Array(8), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), ao = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2];
      weights(p.prims, x, y, z, p.sharp, B, w);
      let sum = 0; for (let j = 0; j < 4; j++) { si[i * 4 + j] = w[j]; sw[i * 4 + j] = Math.round(w[4 + j] * 255); sum += sw[i * 4 + j]; } sw[i * 4] += 255 - sum;
      ao[i] = 255 * (name === 'eyes' ? 0.55 : occlusion(x, y, z, m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]));
    }
    out = { pos: m.pos, nor: m.nor, idx: m.idx, si, sw, ao, region: p.region };
  }
  pieces.set(key, out);
  return out;
}
/** Builds the parts of a shape one at a time; true when there is nothing left to do. */
export function buildStep(kind, lod) { const n = KIT[kind].find((name) => !pieces.has(name + lod)); if (n) { piece(n, lod); return false; } bodyGeometry(kind, lod); return true; }
export const isBuilt = (kind, lod) => cache.has(`${kind}${lod}false`);
/** kind: bat | field | catcher | run. lefty puts the glove on the other hand. Geometry is shared by all players. */
export function bodyGeometry(kind, lod, lefty = false) {
  if (kind === 'bat' || kind === 'run') lefty = false;
  const key = `${kind}${lod}${lefty}`;
  if (cache.has(key)) return cache.get(key);
  const list = shapes(kind, lod, lefty), main = list.reduce((n, p) => n + p.idx.length, 0);
  if (lod < 2) list.push(...shapes(kind, 2, lefty)); // the light body rides along behind the fine one and casts its shadow
  const g = pack(list);
  g.userData.main = main; g.userData.all = g.index.count; g.setDrawRange(0, main);
  cache.set(key, g);
  return g;
}
/** Shadow maps only need an outline: draw the light body at the end of the index instead of the fine one. */
export function shadowBody(mesh) {
  mesh.onBeforeShadow = (r, o, c, sc, g) => { const u = g.userData; if (u.all > u.main) g.setDrawRange(u.main, u.all - u.main); };
  mesh.onAfterShadow = (r, o, c, sc, g) => g.setDrawRange(0, g.userData.main);
}
function shapes(kind, lod, lefty) {
  const list = KIT[kind].map((n) => { const p = piece(n, lod); return p && lefty && (n === 'openR' || n === 'glove' || n === 'laces') ? flip(p) : p; }).filter(Boolean);
  for (const e of extras(kind, lod)) {
    const n = e.pos.length / 3, si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), ao = new Uint8Array(n).fill(255);
    for (let i = 0; i < n; i++) { si[i * 4] = B[e.bone]; sw[i * 4] = 255; if (e.region === R.bill && e.nor[i * 3 + 1] < 0) ao[i] = 90; }
    list.push({ ...e, si, sw, ao });
  }
  return list;
}
function pack(list) {
  let nv = 0, ni = 0; for (const p of list) { nv += p.pos.length / 3; ni += p.idx.length; }
  const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 3), si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4), info = new Uint8Array(nv * 2), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0, k = 0;
  for (const p of list) {
    pos.set(p.pos, v * 3); si.set(p.si, v * 4); sw.set(p.sw, v * 4);
    const n = p.pos.length / 3;
    for (let i = 0; i < n * 3; i++) nor[v * 3 + i] = Math.round(p.nor[i] * 127);
    for (let i = 0; i < n; i++) { info[(v + i) * 2] = p.region; info[(v + i) * 2 + 1] = p.ao[i]; }
    for (let i = 0; i < p.idx.length; i++) idx[k++] = p.idx[i] + v;
    v += n;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
  g.setAttribute('aInfo', new THREE.BufferAttribute(info, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3, 0), 8);
  return g;
}
function flip(p) {
  const f = { ...p, pos: p.pos.slice(), nor: p.nor.slice(), idx: p.idx.slice(), si: p.si.slice() };
  for (let i = 0; i < f.pos.length; i += 3) { f.pos[i] *= -1; f.nor[i] *= -1; }
  for (let i = 0; i < f.idx.length; i += 3) { const t = f.idx[i]; f.idx[i] = f.idx[i + 1]; f.idx[i + 1] = t; }
  for (let i = 0; i < f.si.length; i++) { const n = BONES[f.si[i]]; f.si[i] = n.endsWith('R') ? B[n.slice(0, -1) + 'L'] : n.endsWith('L') ? B[n.slice(0, -1) + 'R'] : f.si[i]; }
  return f;
}
