// Everything beyond the grass: walls, stands, crowd, dugouts, towers, scoreboard, sky.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, lampPanel, skyline, softDot, spectator, wallMarker } from './textures.js';
import { FONT, scenery, smooth } from './util.js';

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

export function createStadium(scene, { fenceDistance, FENCE_HEIGHT = 10 }) {
  const rnd = scenery(4242), parts = [], seats = [];
  const fenceAt = (a, extra, y) => { const r = fenceDistance(a) + extra; return [Math.sin(a) * r, y, -Math.cos(a) * r]; };

  // --- outfield wall: padded panels, yellow line, foul poles
  const N = 96, wall = [], cap = [];
  for (let i = 0; i <= N; i++) {
    const a = -Q + (i / N) * 2 * Q;
    wall.push([fenceAt(a, 0, 0), fenceAt(a, 0, 0.7), fenceAt(a, 0, FENCE_HEIGHT - 0.55)]);
    cap.push([fenceAt(a, -0.06, FENCE_HEIGHT - 0.55), fenceAt(a, -0.06, FENCE_HEIGHT), fenceAt(a, 1.6, FENCE_HEIGHT)]);
  }
  parts.push(quadStrip(wall, (r, i) => (r === 0 ? '#0b2119' : i % 8 === 0 ? '#0c261d' : r === 1 ? '#143a2c' : '#1a4736')));
  parts.push(quadStrip(cap, () => '#cfae3b'));
  for (const s of [-1, 1]) parts.push(box(0.7, 42, 0.7, s * 233.8, 21, -233.8, '#e2c24a'), box(2.6, 30, 0.1, s * 232.4, 26, -233.8, '#8e7d3a'));

  // --- foul territory wall and dugouts
  for (const s of [-1, 1]) {
    parts.push(quadStrip(FOUL.map(([x, z]) => [[s * x, 0, z], [s * x, 3.4, z], [s * x, 3.9, z]]), (r) => (r < 2 ? '#163a2f' : '#39594e')));
    const dx = s * 88, dz = -14, ry = -s * 0.6;
    parts.push(box(1.2, 5.6, 46, dx + s * 9, 2.8, dz + 3, '#0d1626', ry), box(9, 0.7, 48, dx + s * 5, 6, dz + 1, '#26364f', ry),
      box(0.5, 1.4, 46, dx, 0.7, dz - 1, '#2f4260', ry), box(1.2, 1.3, 40, dx + s * 6, 1.2, dz + 1.5, '#5b4a35', ry));
  }

  // --- stands: tiers of stepped seating following a base line, with an occupant for most seats
  function tier(line, y0, depth, rise, fillRate, shade) {
    const rows = Math.round(depth / 3.1);
    const cols = line.map(([x, z, nx, nz]) => {
      const col = [[x, y0 - 6, z], [x, y0, z]];
      for (let r = 1; r <= rows; r++) { const t = r / rows; col.push([x + nx * depth * t, y0 + rise * t, z + nz * depth * t]); }
      return col;
    });
    parts.push(quadStrip(cols, (r) => (r < 2 ? '#1c2940' : r % 2 ? shade : '#1a263b')));
    for (let i = 0; i < line.length - 1; i++) {
      const [x, z, nx, nz] = line[i], [x2, z2, nx2, nz2] = line[i + 1];
      for (let r = 0; r < rows; r++) {
        const t = (r + 0.6) / rows, ax = x + nx * depth * t, az = z + nz * depth * t, bx = x2 + nx2 * depth * t, bz = z2 + nz2 * depth * t;
        const n = Math.floor(Math.hypot(bx - ax, bz - az) / 2.5);
        for (let k = 0; k < n; k++) {
          if (rnd() > fillRate) continue;
          const u = (k + rnd() * 0.5) / n;
          seats.push(ax + (bx - ax) * u, y0 + rise * t + 1.3, az + (bz - az) * u);
        }
      }
    }
    return cols.map((c) => c[c.length - 1]);
  }
  const outfield = (a0, a1) => {
    const line = [];
    for (let i = 0; i <= 12; i++) { const a = a0 + ((a1 - a0) * i) / 12, p = fenceAt(a, 9, 0); line.push([p[0], p[2], Math.sin(a), -Math.cos(a)]); }
    return line;
  };
  const foulLine = (s, off) => FOUL.map(([x, z], i) => {
    const a = FOUL[Math.max(0, i - 1)], b = FOUL[Math.min(FOUL.length - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), nx = -dz / -l, nz = dx / -l;
    return [s * (x + nx * off), z + nz * off, s * nx, nz];
  });
  const crownColour = '#22314c';
  for (const s of [-1, 1]) {
    const ofl = s < 0 ? outfield(-Q, -0.2) : outfield(0.2, Q);
    tier(ofl, FENCE_HEIGHT + 2, 48, 27, 0.8, crownColour);
    const lower = foulLine(s, 2), upper = foulLine(s, 44);
    if (s < 0) { lower.reverse(); upper.reverse(); }
    tier(lower, 5, 44, 20, 0.86, crownColour);
    tier(upper, 40, 40, 27, 0.74, '#1e2c45');
    // fascia of the second deck
    parts.push(quadStrip(foulLine(s, 43.3).map(([x, z]) => [[x, 32, z], [x, 34, z], [x, 38.5, z], [x, 40, z]]), (r) => (r === 1 ? '#c98a3a' : '#2a3b58')));
  }
  // --- batter's eye: plain, dark, directly behind the pitcher's release
  const eye = [];
  for (let i = 0; i <= 8; i++) { const a = -0.2 + i * 0.05; eye.push([fenceAt(a, 8, 0), fenceAt(a, 8, 44), fenceAt(a, 30, 44)]); }
  parts.push(quadStrip(eye, () => '#0a1a18'));

  // --- light towers
  const towers = [[-300, -205], [300, -205], [-215, -395], [215, -395], [-215, -10], [215, -10]];
  for (const [x, z] of towers) parts.push(box(3, 150, 3, x, 75, z, '#2b3444'));

  const geo = mergeGeometries(parts);
  geo.computeVertexNormals();
  const structure = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  scene.add(structure);

  const lampMat = new THREE.MeshBasicMaterial({ map: lampPanel() });
  const glowMat = new THREE.MeshBasicMaterial({ map: softDot('190,212,255'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 });
  const lamps = new THREE.InstancedMesh(new THREE.PlaneGeometry(44, 22), lampMat, 6);
  const glows = new THREE.InstancedMesh(new THREE.PlaneGeometry(150, 110), glowMat, 6);
  const o = new THREE.Object3D();
  towers.forEach(([x, z], i) => {
    o.position.set(x, 156, z); o.lookAt(0, 20, -90); o.updateMatrix();
    lamps.setMatrixAt(i, o.matrix); o.translateZ(3); o.updateMatrix(); glows.setMatrixAt(i, o.matrix);
  });
  scene.add(lamps, glows);

  // --- distance markers
  const marker = new THREE.PlaneGeometry(11, 5.5);
  for (const a of [-Q + 0.045, -Q / 2, 0, Q / 2, Q - 0.045]) {
    const m = new THREE.Mesh(marker, new THREE.MeshBasicMaterial({ map: wallMarker(String(Math.round(fenceDistance(Math.abs(a) > 0.7 ? Q : a)))), transparent: true }));
    const p = fenceAt(a, -0.35, 5.2), u = fenceAt(a - 0.015, 0, 0), v = fenceAt(a + 0.015, 0, 0);
    m.position.set(p[0], p[1], p[2]); m.rotation.y = -Math.atan2(v[2] - u[2], v[0] - u[0]); // flush with the wall
    scene.add(m);
  }

  // --- sky and skyline
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; void main(){ float h=max(d.y,0.); vec3 c=mix(vec3(.030,.052,.105),vec3(.004,.008,.022),smoothstep(0.,.5,h));
      c+=vec3(.035,.032,.03)*exp(-h*9.); gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
  }));
  sky.renderOrder = -10;
  scene.add(sky);
  const city = new THREE.Mesh(new THREE.CylinderGeometry(980, 980, 190, 72, 1, true),
    new THREE.MeshBasicMaterial({ map: skyline(), transparent: true, side: THREE.BackSide, depthWrite: false }));
  city.position.set(0, 92, 0); city.renderOrder = -9;
  scene.add(city);

  // --- crowd: one draw call, animated in the vertex shader
  const count = seats.length / 3;
  const crowdMat = new THREE.ShaderMaterial({
    uniforms: { map: { value: spectator() }, uT: { value: 0 }, uCheer: { value: 0 } },
    vertexShader: `attribute vec3 aCloth; attribute float aRnd; varying vec2 vUv; varying vec3 vC; varying float vS; uniform float uT,uCheer;
      void main(){ vUv=uv; vC=aCloth; vS=aRnd; vec3 p=position;
        float on = smoothstep(aRnd*.8, aRnd*.8+.2, uCheer);
        p.y += on*(.35+.75*abs(sin(uT*(5.+aRnd*3.)+aRnd*40.))) + .05*sin(uT*1.3+aRnd*60.);
        p.x += .06*sin(uT*.7+aRnd*90.);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec3 vC; varying float vS;
      void main(){ vec4 t=texture2D(map,vUv); if(t.a<.5) discard;
        vec3 skin=mix(vec3(.10,.055,.035),vec3(.32,.19,.13),fract(vS*7.3));
        gl_FragColor=vec4(mix(vC,skin,step(.5,t.g))*(.62+.38*vUv.y),1.);
        #include <colorspace_fragment>
      }`,
  });
  const cg = new THREE.PlaneGeometry(2.1, 2.9);
  const cloth = new Float32Array(count * 3), rn = new Float32Array(count);
  const crowd = new THREE.InstancedMesh(cg, crowdMat, count);
  const palette = ['#35507e', '#7a3038', '#4a5260', '#67604f', '#294b45', '#5c4470', '#80603a', '#2d3444', '#6d7482'].map((c) => new THREE.Color(c));
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  o.rotation.set(0, 0, 0);
  order.forEach((src, i) => {
    const x = seats[src * 3], y = seats[src * 3 + 1], z = seats[src * 3 + 2];
    o.position.set(x, y, z); o.rotation.set(0, Math.atan2(-x, -20 - z), 0); o.scale.setScalar(0.9 + rnd() * 0.2); o.updateMatrix();
    crowd.setMatrixAt(i, o.matrix);
    palette[Math.floor(rnd() * palette.length)].clone().multiplyScalar(0.45 + rnd() * 0.4).toArray(cloth, i * 3);
    rn[i] = rnd();
  });
  cg.setAttribute('aCloth', new THREE.InstancedBufferAttribute(cloth, 3));
  cg.setAttribute('aRnd', new THREE.InstancedBufferAttribute(rn, 1));
  crowd.frustumCulled = false;
  scene.add(crowd);

  // --- big board in left-centre
  const boardTex = canvasTexture(1024, 448, () => {}, { anisotropy: 8 });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(112, 49), new THREE.MeshBasicMaterial({ map: boardTex }));
  const bp = fenceAt(-0.42, 66, 78);
  board.position.set(bp[0], bp[1], bp[2]); board.lookAt(0, 50, 0);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(118, 55, 4), new THREE.MeshLambertMaterial({ color: '#27344b' }));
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

  let cheer = 0;
  return {
    drawBoard,
    setCrowd(fraction) { crowd.count = Math.floor(count * fraction); },
    /** amount 0..1 how much of the crowd is on its feet */
    cheer(amount) { cheer = Math.max(cheer, amount); },
    update(t, dt, still) {
      crowdMat.uniforms.uT.value = still ? 0 : t % 10000;
      cheer = Math.max(0, cheer - dt * 0.16);
      crowdMat.uniforms.uCheer.value = still ? 0 : smooth(0, 1, cheer) * 1.0;
    },
    crowdCount: count,
  };
}
