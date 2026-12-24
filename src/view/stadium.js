// Everything beyond the grass: walls, stands, crowd, dugouts, towers, scoreboard, sky.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCrowd } from './crowd.js';
import { canvasTexture, lampPanel, seatRow, skyline, softDot, wallMarker, wallPad } from './textures.js';
import { FONT, scenery } from './util.js';

const Q = Math.PI / 4;
/** Foul-side wall, right field pole to behind home; mirrored for the left. */
const FOUL = [[233.3, -233.3], [237, -212], [192, -140], [137, -72], [98, -16], [76, 26], [52, 52]];

/** Half-width of the park (distance from the centre line to the side wall) at a given depth. */
export function parkHalfWidth(z) {
  if (z <= FOUL[0][1]) return FOUL[0][0];
  for (let i = 1; i < FOUL.length; i++) if (z <= FOUL[i][1]) { const a = FOUL[i - 1], b = FOUL[i]; return a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]); }
  return FOUL[FOUL.length - 1][0];
}

function quadStrip(points, colorOf) {
  // points: array of columns, each a list of [x,y,z] rows (same length)
  const pos = [], col = [], idx = [], rows = points[0].length, c = new THREE.Color();
  points.forEach((column, i) => column.forEach((p, r) => {
    pos.push(p[0], p[1], p[2]); c.set(colorOf(r, i)); col.push(c.r, c.g, c.b);
    if (i < points.length - 1 && r < rows - 1) {
      const a = i * rows + r, b = a + rows;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g.toNonIndexed();
}
function box(w, h, d, x, y, z, color, ry = 0) {
  const g = new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z).toNonIndexed();
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  return g;
}

/** Strip through columns of points with texture coordinates in units of `su` feet along and `sv` rows up. */
function panelStrip(points, su, vs) {
  const pos = [], uv = [], idx = [], rows = points[0].length; let run = 0;
  points.forEach((col, i) => {
    if (i) run += Math.hypot(col[0][0] - points[i - 1][0][0], col[0][2] - points[i - 1][0][2]);
    col.forEach((p, r) => { pos.push(...p); uv.push(run / su, vs[r]); if (i < points.length - 1 && r < rows - 1) { const a = i * rows + r, b = a + rows; idx.push(a, b, a + 1, a + 1, b, b + 1); } });
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const out = g.toNonIndexed(); out.computeVertexNormals(); return out;
}

export function createStadium(renderer, scene, { fenceDistance, FENCE_HEIGHT = 10 }) {
  const rnd = scenery(4242), parts = [], pads = [], decks = [], seats = [], glow = [];
  const fenceAt = (a, extra, y) => { const r = fenceDistance(a) + extra; return [Math.sin(a) * r, y, -Math.cos(a) * r]; };
  const beam = (a, b, t, color) => { // thin square bar between two points
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(), g = new THREE.BoxGeometry(t, l, t).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2).toNonIndexed();
    const c = new THREE.Color(color), n = g.attributes.position.count, k = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(k, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(k, 3)); g.deleteAttribute('normal'); g.deleteAttribute('uv'); parts.push(g);
  };

  // --- outfield wall: padded panels, yellow line, foul poles
  const N = 96, wall = [], cap = [];
  for (let i = 0; i <= N; i++) {
    const a = -Q + (i / N) * 2 * Q;
    wall.push([fenceAt(a, 0, 0), fenceAt(a, 0, FENCE_HEIGHT - 0.4)]);
    cap.push([fenceAt(a, -0.12, FENCE_HEIGHT - 0.4), fenceAt(a, -0.12, FENCE_HEIGHT), fenceAt(a, 1.6, FENCE_HEIGHT)]);
  }
  pads.push(panelStrip(wall, 8, [0, 1]));
  parts.push(quadStrip(cap, () => '#c9a632'));
  for (const s of [-1, 1]) {
    parts.push(box(0.6, 46, 0.6, s * 233.8, 23, -233.8, '#d9b83e'));
    for (let i = 0; i <= 12; i++) beam([s * 233.6, 11 + i * 2.8, -233.8], [s * 231.2, 11 + i * 2.8, -233.8], 0.12, '#b59a3a');
    beam([s * 231.2, 11, -233.8], [s * 231.2, 44.6, -233.8], 0.16, '#b59a3a');
  }

  // --- foul territory wall, backstop and dugouts
  const BACK = [[52, 52], [34, 63], [14, 68], [-14, 68], [-34, 63], [-52, 52]];
  pads.push(panelStrip(BACK.map(([x, z]) => [[x, 0, z], [x, 4.4, z]]), 8, [0, 1]));
  for (let x = -52; x <= 52; x += 13) beam([x, 4, 68 - Math.abs(x) * 0.3], [x, 34, 76 - Math.abs(x) * 0.3], 0.3, '#20252e');
  for (const s of [-1, 1]) {
    pads.push(panelStrip(FOUL.map(([x, z]) => [[s * x, 0, z], [s * x, 3.7, z]]), 8, [0, 1]));
    for (let i = 0; i < FOUL.length - 1; i++) { const [x, z] = FOUL[i], [x2, z2] = FOUL[i + 1]; beam([s * x, 3.85, z], [s * x2, 3.85, z2], 0.3, '#2d4d43'); beam([s * x, 5.4, z], [s * x2, 5.4, z2], 0.14, '#7d8794'); beam([s * x, 3.8, z], [s * x, 5.4, z], 0.16, '#7d8794'); }
    const dx = s * 88, dz = -14, ry = -s * 0.6, c = Math.cos(ry), sn = Math.sin(ry), W = (x, y, z) => [dx + x * c + z * sn, y, dz - x * sn + z * c]; // dugout space: x away from the field for s=1
    parts.push(box(1, 6.6, 46, ...W(s * 9, 3.3, 0), '#1c2740', ry), box(10.5, 0.8, 48, ...W(s * 4.6, 6.9, 0), '#2c3d5c', ry), box(0.35, 0.9, 48.2, ...W(-s * 0.6, 6.85, 0), '#b9402f', ry),
      box(1.4, 1.5, 42, ...W(s * 7, 0.9, 0), '#7a5a38', ry), box(0.4, 1.6, 42, ...W(s * 7.8, 2.2, 0), '#6a4d30', ry), box(0.7, 1.3, 46, ...W(0, 0.65, 0), '#1c5138', ry), box(1, 6.6, 1, ...W(s * 4.5, 3.3, 23.5), '#26344f', ry), box(1, 6.6, 1, ...W(s * 4.5, 3.3, -23.5), '#26344f', ry));
    beam(W(0, 3.6, -23), W(0, 3.6, 23), 0.17, '#97a1ae'); beam(W(0, 2.5, -23), W(0, 2.5, 23), 0.1, '#97a1ae');
    for (let z = -23; z <= 23; z += 5.75) beam(W(0, 1.2, z), W(0, z % 11.5 ? 3.6 : 6.6, z), 0.17, '#97a1ae');
    glow.push(box(0.3, 0.25, 40, ...W(s * 5, 6.4, 0), '#fff2d8', ry));
  }

  // --- stands: tiers of seating following a base line, split by aisles, with a spectator in most seats
  const ROW = 3.1, SEAT = 1.9;
  function tier(line, y0, depth, rise, fillRate) {
    const rows = Math.round(depth / ROW), len = [0];
    for (let i = 1; i < line.length; i++) len.push(len[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
    const at = (i, u, t) => { const a = line[i], b = line[i + 1], l = (k) => a[k] + (b[k] - a[k]) * u; return [l(0) + l(2) * depth * t, y0 + rise * t, l(1) + l(3) * depth * t]; };
    decks.push(panelStrip(line.map(([x, z, nx, nz]) => [[x, y0, z], [x + nx * depth, y0 + rise, z + nz * depth]]), SEAT, [0, rows]));
    parts.push(quadStrip(line.map(([x, z]) => [[x, y0 - 5.5, z], [x, y0 + 0.9, z]]), () => '#39465e'), quadStrip(line.map(([x, z, nx, nz]) => [[x + nx * depth, y0 + rise, z + nz * depth], [x + nx * depth, y0 + rise + 8, z + nz * depth]]), () => '#2a3448'));
    for (let i = 0; i < line.length - 1; i++) {
      const [x, z] = line[i], [x2, z2] = line[i + 1]; beam([x, y0 + 2.6, z], [x2, y0 + 2.6, z2], 0.16, '#8f99a6');
      const L = len[i + 1] - len[i];
      for (let s0 = Math.ceil(len[i] / 42) * 42; s0 < len[i + 1]; s0 += 42) { // aisles
        const u = (s0 - len[i]) / L, w = 1.6 / L, p = [at(i, u - w, 0), at(i, u + w, 0), at(i, u - w, 1), at(i, u + w, 1)].map(([a, b, c]) => [a, b + 0.25, c]);
        parts.push(quadStrip([[p[0], p[2]], [p[1], p[3]]], () => '#4b5059'));
      }
      for (let r = 0; r < rows; r++) {
        const t = (r + 0.35) / rows, n = Math.floor(L / SEAT);
        for (let k = 0; k < n; k++) {
          const u = (k + 0.5) / n, s0 = (len[i] + u * L) % 42; if (s0 < 2.6 || s0 > 39.4 || rnd() > fillRate) continue;
          const p = at(i, u, t); seats.push(p[0], p[1] - 0.3, p[2]);
        }
      }
    }
  }
  const outfield = (a0, a1) => {
    const line = [];
    for (let i = 0; i <= 12; i++) { const a = a0 + ((a1 - a0) * i) / 12, p = fenceAt(a, 9, 0); line.push([p[0], p[2], Math.sin(a), -Math.cos(a)]); }
    return line;
  };
  // foul-side stands turn the corner and run on behind home plate
  const BOWL = [...FOUL, [34, 63], [0, 69]];
  const foulLine = (s, off) => BOWL.map(([x, z], i) => {
    const a = BOWL[Math.max(0, i - 1)], b = i === BOWL.length - 1 ? [-34, 63] : BOWL[i + 1];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), nx = -dz / -l, nz = dx / -l;
    return i === BOWL.length - 1 ? [0, z + off, 0, 1] : [s * (x + nx * off), z + nz * off, s * nx, nz];
  });
  const ribbon = [];
  for (const s of [-1, 1]) {
    tier(s < 0 ? outfield(-Q, -0.2) : outfield(0.2, Q), FENCE_HEIGHT + 2, 48, 27, 0.84);
    const lower = foulLine(s, 2), upper = foulLine(s, 44);
    if (s < 0) { lower.reverse(); upper.reverse(); }
    tier(lower, 5, 44, 20, 0.9); tier(upper, 40, 42, 28, 0.78);
    // second deck: slab, underside, light ribbon and roof
    const f = foulLine(s, 43.3), col = (fn) => f.map(fn);
    parts.push(quadStrip(col(([x, z]) => [[x, 32, z], [x, 34.6, z]]), () => '#3c4a63'), quadStrip(col(([x, z]) => [[x, 37.4, z], [x, 40.6, z]]), () => '#3c4a63'), quadStrip(col(([x, z, nx, nz]) => [[x, 32, z], [x + nx * 30, 32, z + nz * 30]]), () => '#161d2b'));
    const rb = panelStrip(s < 0 ? col(([x, z]) => [[x, 34.6, z], [x, 37.4, z]]).reverse() : col(([x, z]) => [[x, 34.6, z], [x, 37.4, z]]), 46, [0, 1]); ribbon.push(rb);
    parts.push(quadStrip(col(([x, z, nx, nz]) => [[x + nx * 14, 86, z + nz * 14], [x + nx * 46, 80, z + nz * 46]]), () => '#1a2232'), quadStrip(col(([x, z, nx, nz]) => [[x + nx * 14, 86, z + nz * 14], [x + nx * 14, 89, z + nz * 14]]), () => '#55627a'));
    for (let i = 0; i < f.length - 1; i++) { const [x, z, nx, nz] = f[i]; beam([x + nx * 42, 66, z + nz * 42], [x + nx * 18, 85, z + nz * 18], 0.7, '#4a566c'); }
  }
  // --- batter's eye: dark green panels, lit from above and fading towards the wall, calm behind the pitcher's release
  const eye = [], EYE = ['#132a20', '#18352a', '#1f4335', '#29543f', '#315f49'];
  for (let i = 0; i <= 16; i++) { const a = -0.2 + i * 0.025; eye.push([0, 11, 22, 33, 44].map((y) => fenceAt(a, 8, y))); }
  parts.push(quadStrip(eye, (r) => EYE[r]), quadStrip(eye.map((c, i) => { const a = -0.2 + i * 0.025; return [c[4], fenceAt(a, 30, 44)]; }), () => '#315f49'));
  for (let i = 0; i <= 16; i += 2) { const a = -0.2 + i * 0.025; beam(fenceAt(a, 7.8, 10), fenceAt(a, 7.8, 44), 0.3, '#12261e'); }
  for (const y of [22, 33]) for (let i = 0; i < 16; i++) beam(fenceAt(-0.2 + i * 0.025, 7.8, y), fenceAt(-0.175 + i * 0.025, 7.8, y), 0.22, '#12261e');

  // --- light towers: lattice masts with banks of lamps
  const towers = [[-300, -205], [300, -205], [-215, -395], [215, -395], [-215, -10], [215, -10]];
  for (const [x, z] of towers) {
    const steel = '#4b5563', leg = (sx, sz, y) => [x + sx * (4.2 - y * 0.017), y, z + sz * (4.2 - y * 0.017)];
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { beam(leg(a, b, 0), leg(a, b, 148), 0.7, steel); const c = -b, d = a; for (let y = 40; y < 146; y += 15) beam(leg(a, b, y), leg(c, d, y + 15), 0.32, steel); }
  }

  const geo = mergeGeometries(parts.map((g) => { for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'color') g.deleteAttribute(k); return g; }));
  geo.computeVertexNormals();
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide, envMapIntensity: 0.8, ...o }), add = (g, m, sh = true) => { const x = new THREE.Mesh(g, m); x.receiveShadow = sh; scene.add(x); return x; };
  add(geo, std({ vertexColors: true })); add(mergeGeometries(pads), std({ map: wallPad(), roughness: 0.55 }));
  add(mergeGeometries(decks), std({ map: seatRow(), roughness: 0.6 }));
  add(mergeGeometries(glow.map((g) => { g.deleteAttribute('color'); return g; })), new THREE.MeshBasicMaterial({ color: '#ffe9c4' }));
  // the light ribbon scrolls quietly: dim, away from the pitch, and still when motion is reduced
  const ribbonTex = canvasTexture(1024, 64, (g, w, h) => {
    g.fillStyle = '#0a1226'; g.fillRect(0, 0, w, h); g.font = `800 40px ${FONT}`; g.textBaseline = 'middle'; g.fillStyle = '#c4934a'; g.fillText('NIGHT DUEL BASEBALL', 60, 34); g.fillStyle = '#5f7fae'; g.fillText('MAKE SOME NOISE', 610, 34);
    g.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i < h; i += 4) g.fillRect(0, i, w, 1);
  }, { repeat: true, anisotropy: 8 });
  add(mergeGeometries(ribbon), new THREE.MeshBasicMaterial({ map: ribbonTex, side: THREE.DoubleSide }), false);

  const lampMat = new THREE.MeshBasicMaterial({ map: lampPanel(), color: new THREE.Color(3.2, 3.2, 3.1) });
  const glowMat = new THREE.MeshBasicMaterial({ map: softDot('190,212,255'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.42 });
  const lamps = new THREE.InstancedMesh(new THREE.PlaneGeometry(46, 23), lampMat, 6);
  const glows = new THREE.InstancedMesh(new THREE.PlaneGeometry(190, 140), glowMat, 6);
  const o = new THREE.Object3D();
  towers.forEach(([x, z], i) => {
    o.position.set(x, 158, z); o.lookAt(0, 20, -90); o.updateMatrix();
    lamps.setMatrixAt(i, o.matrix); o.translateZ(6); o.updateMatrix(); glows.setMatrixAt(i, o.matrix);
  });
  scene.add(lamps, glows);

  // --- distance markers
  const marker = new THREE.PlaneGeometry(11, 5.5);
  for (const a of [-Q + 0.045, -Q / 2, 0, Q / 2, Q - 0.045]) {
    const m = new THREE.Mesh(marker, new THREE.MeshStandardMaterial({ roughness: 0.6, map: wallMarker(String(Math.round(fenceDistance(Math.abs(a) > 0.7 ? Q : a)))), transparent: true }));
    const p = fenceAt(a, -0.35, 5.2), u = fenceAt(a - 0.015, 0, 0), v = fenceAt(a + 0.015, 0, 0);
    m.position.set(p[0], p[1], p[2]); m.rotation.y = -Math.atan2(v[2] - u[2], v[0] - u[0]); // flush with the wall
    scene.add(m);
  }

  // --- sky and skyline
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; void main(){ float h=max(d.y,0.); vec3 c=mix(vec3(.013,.021,.044),vec3(.0018,.0032,.009),smoothstep(0.,.55,h));
      c+=vec3(.060,.050,.044)*exp(-h*12.)+vec3(.012,.017,.028)*exp(-h*3.5); gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
  }));
  sky.renderOrder = -10;
  scene.add(sky);
  const city = new THREE.Mesh(new THREE.CylinderGeometry(980, 980, 230, 72, 1, true),
    new THREE.MeshBasicMaterial({ map: skyline(), transparent: true, side: THREE.BackSide, depthWrite: false }));
  city.position.set(0, 138, 0); // high enough to be seen over the stands
  city.renderOrder = -9;
  scene.add(city);

  let crowd = null, share = 1;

  // --- big board in left-centre
  const boardTex = canvasTexture(1024, 448, () => {}, { anisotropy: 8 });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(112, 49), new THREE.MeshBasicMaterial({ map: boardTex }));
  const bp = fenceAt(-0.42, 66, 78);
  board.position.set(bp[0], bp[1], bp[2]); board.lookAt(0, 50, 0);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(118, 55, 4), std({ color: '#27344b' }));
  frame.position.copy(board.position); frame.quaternion.copy(board.quaternion); frame.translateZ(-2.3);
  scene.add(board, frame);
  let boardKey = '';
  function drawBoard(state) {
    const t = state?.teams;
    const key = t ? `${t.away.runs},${t.home.runs},${t.away.hits},${t.home.hits},${state.inning},${state.half}` : 'idle';
    if (key === boardKey) return;
    boardKey = key;
    const g = boardTex.userData.ctx;
    g.fillStyle = '#0a1120'; g.fillRect(0, 0, 1024, 448);
    g.textBaseline = 'middle';
    if (t) { // dark until a game starts
      g.fillStyle = '#8ea0bd'; g.font = `700 54px ${FONT}`; g.textAlign = 'center';
      g.fillText('R', 730, 62); g.fillText('H', 900, 62);
      g.textAlign = 'left'; g.fillText(`${state.half === 'top' ? 'TOP' : 'BOT'} ${state.inning}`, 56, 62);
      [t.away, t.home].forEach((tm, i) => {
        const y = 175 + i * 165;
        g.fillStyle = tm.primary; g.fillRect(36, y - 66, 18, 132);
        g.fillStyle = '#d9dfe8'; g.font = `800 120px ${FONT}`; g.textAlign = 'left'; g.fillText(tm.abbr, 86, y + 6);
        g.textAlign = 'center'; g.fillStyle = '#e0bd62'; g.fillText(String(tm.runs), 730, y + 6);
        g.fillStyle = '#9fb0c9'; g.fillText(String(tm.hits), 900, y + 6);
      });
    }
    boardTex.needsUpdate = true;
  }
  drawBoard(null);

  return {
    drawBoard, setCrowd(f) { share = f; crowd?.set(f); },
    /** Fill the seats. Separate, because photographing the spectators takes a moment. */
    populate() { crowd = createCrowd(renderer, scene, seats); crowd.set(share); },
    /** amount 0..1 how much of the crowd is on its feet */
    cheer: (a) => crowd?.cheer(a),
    update(t, dt, still) { crowd?.update(t, dt, still); ribbonTex.offset.x = still ? 0 : (t * 0.03) % 1; },
  };
}
