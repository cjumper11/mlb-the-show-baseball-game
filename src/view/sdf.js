// Smooth surfaces from distance fields. Shapes are blended capsules; the mesher is a block-culled surface net
// whose vertices are projected back onto the field, so meshes are even and normals are exact.

/** Blended capsule from a to b. o: bulge (belly in the middle), sq [x,y,z] stretch of the section, k blend width. */
export function cap(bone, a, b, ra, rb = ra, o = {}) {
  const s = o.sq ?? [1, 1, 1];
  return { bone, ax: a[0], ay: a[1], az: a[2], bx: (b[0] - a[0]) / s[0], by: (b[1] - a[1]) / s[1], bz: (b[2] - a[2]) / s[2], ra, rb, g: o.bulge ?? 0, k: o.k ?? 0.08, sx: 1 / s[0], sy: 1 / s[1], sz: 1 / s[2], m: Math.min(s[0], s[1], s[2]), cut: !!o.cut };
}
export const blob = (bone, c, r, o) => cap(bone, c, c, r, r, o);
/** The same shape on the other side of the body; bone names ending in R become L. */
export const mirror = (p) => ({ ...p, id: undefined, bone: p.bone.replace(/R$/, 'L'), ax: -p.ax, bx: -p.bx });
export const both = (...list) => list.flatMap((p) => [p, mirror(p)]);

export function dist(p, x, y, z) {
  x = (x - p.ax) * p.sx; y = (y - p.ay) * p.sy; z = (z - p.az) * p.sz;
  const l2 = p.bx * p.bx + p.by * p.by + p.bz * p.bz;
  let t = l2 > 0 ? (x * p.bx + y * p.by + z * p.bz) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  x -= p.bx * t; y -= p.by * t; z -= p.bz * t;
  return (Math.sqrt(x * x + y * y + z * z) - (p.ra + (p.rb - p.ra) * t + p.g * 4 * t * (1 - t))) * p.m;
}
export function union(prims, x, y, z) {
  let d = 9;
  for (let i = 0; i < prims.length; i++) {
    const p = prims[i], e = dist(p, x, y, z), k = p.k;
    if (p.cut) { const h = Math.max(k - Math.abs(d + e), 0) / k; d = Math.max(d, -e) + h * h * k * 0.25; } else { const h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * 0.25; }
  }
  return d;
}

/** part: { prims, clip(x,y,z,d) -> d }. Returns plain arrays. */
export function mesh(part, cell) {
  const { prims, clip } = part;
  const f = clip ? (x, y, z) => clip(x, y, z, union(prims, x, y, z)) : (x, y, z) => union(prims, x, y, z);
  let [lo, hi] = bounds(prims, cell * 2);
  const B = 4, n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell / B) * B + 1);
  const [nx, ny, nz] = n, sy = nx, sz = nx * ny, V = new Float32Array(nx * ny * nz), reach = cell * (B * 0.87 + 1.3) * 1.35;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = f(lo[0] + (i + B / 2 - 0.5) * cell, lo[1] + (j + B / 2 - 0.5) * cell, lo[2] + (k + B / 2 - 0.5) * cell), far = Math.abs(c) > reach;
    for (let kk = k; kk < Math.min(k + B, nz); kk++) for (let jj = j; jj < Math.min(j + B, ny); jj++) for (let ii = i; ii < Math.min(i + B, nx); ii++) {
      V[ii + jj * sy + kk * sz] = far ? c : f(lo[0] + ii * cell, lo[1] + jj * cell, lo[2] + kk * cell);
    }
  }
  const id = new Int32Array(V.length).fill(-1), pos = [], nor = [], idx = [], e = cell * 0.3;
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = i + j * sy + k * sz;
    let mask = 0;
    for (let c = 0; c < 8; c++) if (V[o + (c & 1) + (c >> 1 & 1) * sy + (c >> 2) * sz] < 0) mask |= 1 << c;
    if (mask === 0 || mask === 255) continue;
    let x = 0, y = 0, z = 0, m = 0;
    for (let c = 0; c < 8; c++) for (let a = 1; a < 8; a <<= 1) {
      if (c & a) continue;
      const q = c | a;
      if ((mask >> c & 1) === (mask >> q & 1)) continue;
      const va = V[o + (c & 1) + (c >> 1 & 1) * sy + (c >> 2) * sz], vb = V[o + (q & 1) + (q >> 1 & 1) * sy + (q >> 2) * sz], t = va / (va - vb);
      x += (c & 1) + (a === 1 ? t : 0); y += (c >> 1 & 1) + (a === 2 ? t : 0); z += (c >> 2) + (a === 4 ? t : 0); m++;
    }
    x = lo[0] + (i + x / m) * cell; y = lo[1] + (j + y / m) * cell; z = lo[2] + (k + z / m) * cell;
    let gx = 0, gy = 1, gz = 0;
    for (let it = 0; it < 2; it++) {
      const a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d4 = f(x + e, y + e, z + e); // four samples on a tetrahedron
      gx = (a - b - c + d4) / 2; gy = (-a - b + c + d4) / 2; gz = (-a + b - c + d4) / 2;
      const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
      if (it === 0) { let d = f(x, y, z) / Math.max(l / (2 * e), 0.5); d = Math.max(-cell * 0.6, Math.min(cell * 0.6, d)); x -= gx * d; y -= gy * d; z -= gz * d; }
    }
    id[o] = pos.length / 3; pos.push(x, y, z); nor.push(gx, gy, gz);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = i + j * sy + k * sz, s = V[o] < 0;
    if (s !== V[o + 1] < 0) quad(id[o - sy - sz], id[o - sz], id[o], id[o - sy], !s);
    if (s !== V[o + sy] < 0) quad(id[o - 1 - sz], id[o - 1], id[o], id[o - sz], !s);
    if (s !== V[o + sz] < 0) quad(id[o - 1 - sy], id[o - sy], id[o], id[o - 1], !s);
  }
  return { pos, nor, idx };
}
function bounds(prims, pad) {
  const lo = [9, 9, 9], hi = [-9, -9, -9];
  for (const p of prims) {
    if (p.cut) continue;
    const r = Math.max(p.ra, p.rb) + Math.max(0, p.g) + 0.03 + p.k * 0.6;
    [[p.ax, p.bx, p.sx], [p.ay, p.by, p.sy], [p.az, p.bz, p.sz]].forEach(([a, b, s], i) => { lo[i] = Math.min(lo[i], a - r / s, a + b / s - r / s); hi[i] = Math.max(hi[i], a + r / s, a + b / s + r / s); });
  }
  return [lo.map((v) => v - pad), hi.map((v) => v + pad)];
}
/** Blend weights: the four bones whose shapes are nearest, falling off with distance. */
const near = new Float32Array(64), used = [];
export function weights(prims, x, y, z, sharp, boneId, out) {
  used.length = 0;
  for (let i = 0; i < prims.length; i++) {
    const p = prims[i]; if (p.cut) continue;
    const d = dist(p, x, y, z), b = p.id ??= boneId[p.bone];
    if (!used.includes(b)) { used.push(b); near[b] = d; } else if (d < near[b]) near[b] = d;
  }
  let s = 0, d0 = 0;
  for (let i = 0; i < 4; i++) {
    let k = -1; for (let j = 0; j < used.length; j++) if (used[j] >= 0 && (k < 0 || near[used[j]] < near[used[k]])) k = j;
    if (k < 0) { out[i] = 0; out[4 + i] = 0; continue; }
    const b = used[k]; used[k] = -1; if (i === 0) d0 = near[b];
    out[i] = b; s += out[4 + i] = Math.exp(-(near[b] - d0) * sharp);
  }
  for (let i = 4; i < 8; i++) out[i] /= s;
}
