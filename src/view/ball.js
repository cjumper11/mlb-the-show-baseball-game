// The ball is the most important thing on screen: unlit white, a dark rim, a soft halo, a short trail and a shadow.
import * as THREE from 'three';
import { softDot, canvasTexture } from './textures.js';
import { clamp, damp, lerp, smooth } from './util.js';
import { moundHeight } from './field.js';
import { parkHalfWidth } from './stadium.js';

const TRAIL = 26, G = 32.17, H = 1 / 120;

export function createBall(scene, fenceDistance) {
  const out = { x: 0, y: 0, z: 0, visible: false, sx: 0, sy: 0, sz: 0, landing: { active: false, x: 0, z: 0, t: 0 } };
  // hide with the real figure-of-eight seam, stitch by stitch
  const seam = canvasTexture(512, 256, (g, w, h) => {
    g.fillStyle = '#f6f4ee'; g.fillRect(0, 0, w, h);
    const at = (t) => { const A = 0.76, B = 0.24, x = A * Math.cos(t) + B * Math.cos(3 * t), y = A * Math.sin(t) - B * Math.sin(3 * t), z = 2 * Math.sqrt(A * B) * Math.sin(2 * t); return [(Math.atan2(y, x) / (2 * Math.PI) + 0.5) * w, (Math.acos(z) / Math.PI) * h]; };
    g.lineCap = 'round';
    for (let i = 0; i < 216; i++) {
      const [x, y] = at((i / 216) * 2 * Math.PI), [x2, y2] = at(((i + 1) / 216) * 2 * Math.PI); if (Math.abs(x2 - x) > 60) continue;
      const l = Math.hypot(x2 - x, y2 - y) || 1, tx = (x2 - x) / l, ty = (y2 - y) / l;
      g.strokeStyle = '#cfcac0'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
      g.strokeStyle = '#c4302b'; g.lineWidth = 2.6; if (i % 2) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x + tx * 2, y + ty * 2); g.lineTo(x - tx * 4 - ty * s * 9, y - ty * 4 + tx * s * 9); g.stroke(); }
    }
  }, { anisotropy: 8 });
  // always bright, whatever the light: only a gentle shade on the underside gives it form
  const skin = new THREE.MeshBasicMaterial({ map: seam, transparent: true, toneMapped: false, fog: false });
  skin.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vN2;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvN2=normalize(mat3(modelMatrix)*position);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vN2;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb*=mix(.62,1.04,smoothstep(-.9,.45,dot(normalize(vN2),normalize(vec3(-.45,.8,.45)))));');
  };
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), skin);
  const rim = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: '#04070d', side: THREE.BackSide, transparent: true, opacity: 0.6, fog: false }));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot('235,243,255'), transparent: true, depthWrite: false, opacity: 0.3, toneMapped: false, fog: false }));
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: softDot('0,0,0'), transparent: true, depthWrite: false, opacity: 0.7, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -12 }));
  halo.renderOrder = 18; rim.renderOrder = 19; ball.renderOrder = 20; shadow.renderOrder = 3;

  // trail ribbon
  const hx = new Float32Array(TRAIL), hy = new Float32Array(TRAIL), hz = new Float32Array(TRAIL);
  let head = 0, len = 0;
  const pos = new Float32Array(TRAIL * 6), al = new Float32Array(TRAIL * 2), idx = [];
  for (let i = 0; i < TRAIL - 1; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
  for (let i = 0; i < TRAIL; i++) al[i * 2] = al[i * 2 + 1] = Math.pow(1 - i / (TRAIL - 1), 1.7);
  const tg = new THREE.BufferGeometry(), pa = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
  tg.setAttribute('position', pa); tg.setAttribute('a', new THREE.BufferAttribute(al, 1)); tg.setIndex(idx);
  const trail = new THREE.Mesh(tg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { o: { value: 0.4 }, c: { value: new THREE.Color(0.86, 0.93, 1) } },
    vertexShader: 'attribute float a; varying float v; void main(){ v=a; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying float v; uniform float o; uniform vec3 c; void main(){ gl_FragColor=vec4(c,v*o); }',
  }));
  trail.frustumCulled = false; trail.renderOrder = 17;

  // landing marker: two rings, closing in as the ball comes down
  const ringMat = new THREE.MeshBasicMaterial({ color: '#ffd85a', transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, toneMapped: false, fog: false });
  const inner = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2), ringMat);
  const outer = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48).rotateX(-Math.PI / 2), ringMat);
  inner.renderOrder = outer.renderOrder = 4; inner.visible = outer.visible = false;
  scene.add(shadow, trail, halo, rim, ball, inner, outer);

  let px = 0, py = 0, pz = 0, had = false, vx = 0, vy = 0, vz = 0, hv = 0, predictIn = 0, grounded = false, holdK = 0, hot = 0;
  const hp = { x: 0, y: 0, z: 0 }, met = { x: 0, y: 0, z: 0, k: 0 }; // met: how far the drawn ball is from the true one just after contact
  const L = out.landing;
  function clearTrail() { len = 0; }

  function predict(b) {
    // recover acceleration from the last steps, split into drag and lift, and integrate to the ground
    const ax = (b.ax), ay = b.ay + G, az = b.az, s = Math.hypot(vx, vy, vz) || 1, h = Math.hypot(vx, vz) || 1e-3;
    const drag = clamp(-(ax * vx + ay * vy + az * vz) / (s * s * s), 0, 0.01);
    const nx = -vy * vx / (h * s), ny = h / s, nz = -vy * vz / (h * s);
    const lift = clamp((ax * nx + ay * ny + az * nz) / (s * s), 0, 0.004);
    let x = b.x, y = b.y, z = b.z, ux = vx, uy = vy, uz = vz, t = 0;
    const d = 1 / 60;
    while (y > 0.12 && t < 9) {
      const S = Math.hypot(ux, uy, uz), hh = Math.hypot(ux, uz) || 1e-3, l = lift * S;
      const cx = -drag * S * ux - l * uy * ux / hh, cy = -G - drag * S * uy + l * hh, cz = -drag * S * uz - l * uy * uz / hh;
      ux += cx * d; uy += cy * d; uz += cz * d; x += ux * d; y += uy * d; z += uz * d; t += d;
    }
    const fresh = !L.active;
    L.active = t > 0.35; L.t = t;
    if (fresh) { L.x = x; L.z = z; } else { L.x += (x - L.x) * 0.5; L.z += (z - L.z) * 0.5; }
  }
  const size = [0.13, 0], acc = { x: 0, y: 0, z: 0, ax: 0, ay: 0, az: 0 };

  return Object.assign(out, {
    reset() { holdK = met.k = 0; this.heat(0); had = false; clearTrail(); hv = 0; grounded = true; L.active = false; },
    beforeStep(b) {
      if (b.visible) {
        if (had) {
          const nx = (b.x - px) / H, ny = (b.y - py) / H, nz = (b.z - pz) / H, jump = Math.abs(nx) + Math.abs(ny) + Math.abs(nz) > 480;
          if (jump) { clearTrail(); hv = 0; } else {
            if (hv > 0) { acc.ax = (nx - vx) / H; acc.ay = (ny - vy) / H; acc.az = (nz - vz) / H; }
            vx = nx; vy = ny; vz = nz; hv++;
          }
        } else { clearTrail(); hv = 0; }
        head = (head + 1) % TRAIL; hx[head] = b.x; hy[head] = b.y; hz[head] = b.z; if (len < TRAIL) len++;
      }
      px = b.x; py = b.y; pz = b.z; had = b.visible;
    },
    /** Slides the drawn ball into the glove or hand of whoever has it. */
    hold(h, dt) {
      holdK = damp(holdK, h.on ? 1 : 0, h.on ? 22 : 45, dt);
      if (holdK < 0.02 || !ball.visible) return;
      if (h.on) { hp.x = h.x; hp.y = h.y; hp.z = h.z; }
      const p = ball.position;
      p.set(lerp(p.x, hp.x, holdK), lerp(p.y, hp.y, holdK), lerp(p.z, hp.z, holdK));
      rim.position.copy(p); halo.position.copy(p);
      const k = lerp(1, (0.125 + size[1] * 0.0009) / size[0], holdK); // in the hand it is life-size
      ball.scale.multiplyScalar(k); rim.scale.multiplyScalar(k); halo.scale.multiplyScalar(1 - holdK * 0.5);
      if (holdK > 0.4) { trail.visible = false; if (hot) this.heat(0); } // the glow of a well-hit ball ends in the glove
    },
    /** Call on the frame of contact, once the bat is posed: a very early or late swing meets the ball further out or deeper than arms can reach, so the ball leaves from the barrel and eases onto its true path. Returns the point. */
    meet(bat) {
      if (!bat.on || !ball.visible) return null;
      const { a, b } = bat, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
      const k = clamp(((out.x - a[0]) * dx + (out.y - a[1]) * dy + (out.z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz || 1), 0.6, 0.95);
      const x = a[0] + dx * k - out.x, y = a[1] + dy * k - out.y, z = a[2] + dz * k - 0.2 - out.z;
      if (Math.hypot(x, y, z) > 5) return null;
      met.x = x; met.y = y; met.z = z; met.k = 1;
      const p = ball.position.set(out.x + x, out.y + y, out.z + z); rim.position.copy(p); halo.position.copy(p); shadow.position.x = p.x; shadow.position.z = p.z;
      return p;
    },
    /** 0 = normal pitch trail, 1 = blazing, for squared-up contact */
    heat(k) { hot = k; trail.material.uniforms.o.value = 0.4 + 0.5 * k; trail.material.uniforms.c.value.setRGB(0.86 + 0.14 * k, 0.93 - 0.15 * k, 1 - 0.7 * k); },
    onContact() { hv = 0; grounded = false; predictIn = 4; clearTrail(); },
    onGround() { grounded = true; L.active = false; },
    /** hidden: the ball is in the catcher's glove, right under the camera */
    render(state, alpha, camera, dt, t, hidden) {
      const b = state.ball;
      const jump = !had || Math.abs(b.x - px) + Math.abs(b.y - py) + Math.abs(b.z - pz) > 4;
      out.visible = b.visible;
      if (jump) { out.x = b.x; out.y = b.y; out.z = b.z; } else { out.x = lerp(px, b.x, alpha); out.y = lerp(py, b.y, alpha); out.z = lerp(pz, b.z, alpha); }
      out.sx = jump ? 9 : b.x - px; out.sy = jump ? 9 : b.y - py; out.sz = jump ? 9 : b.z - pz;
      met.k = met.k < 0.02 ? 0 : met.k * Math.exp(-dt * 18);
      const ox = met.x * met.k, oy = met.y * met.k, oz = met.z * met.k, x = out.x + ox, y = out.y + oy, z = out.z + oz, vis = b.visible && !hidden;
      ball.visible = rim.visible = halo.visible = shadow.visible = vis;
      trail.visible = vis && len > 2;
      if (vis) {
        // Gently enlarged with distance so it never falls below a few pixels.
        const d = camera.position.distanceTo(ball.position.set(x, y, z));
        const r = state.solid ? 0.122 + d * 0.0011 : 0.13 + d * 0.0021 + Math.max(0, d - 70) * 0.0018; size[0] = r; size[1] = d; // solid: a replay, where it can be nearer life-size
        ball.scale.setScalar(r); rim.position.copy(ball.position); rim.scale.setScalar(r * (state.solid ? 1.04 : 1.13));
        halo.position.copy(ball.position); halo.scale.setScalar(r * 7);
        ball.rotation.x = -t * 24; ball.rotation.z = 0.5;
        const g = moundHeight(x, z), hgt = Math.max(0, y - g);
        shadow.visible = Math.hypot(x, z) < 420;
        shadow.position.set(x, g + 0.06, z); shadow.scale.setScalar(r * 3.2 + hgt * 0.035); shadow.material.opacity = 0.75 / (1 + hgt * 0.018);
        if (state.solid) trail.material.uniforms.o.value = 0.26 + 0.3 * smooth(30, 120, d); // close to the lens a bright streak would look solid
        if (trail.visible) {
          const vX = camera.position.x - x, vY = camera.position.y - y, vZ = camera.position.z - z;
          for (let i = 0; i < TRAIL; i++) {
            const n = Math.min(i, len) - 1, k = i <= 0 ? -1 : (head - Math.min(n, len - 1) + TRAIL * 2) % TRAIL;
            const ax = k < 0 ? x : hx[k] + ox, ay = k < 0 ? y : hy[k] + oy, az = k < 0 ? z : hz[k] + oz;
            const k2 = (head - Math.min(n + 1, len - 1) + TRAIL * 2) % TRAIL;
            let dx = ax - hx[k2] - ox, dy = ay - hy[k2] - oy, dz = az - hz[k2] - oz;
            let sx = dy * vZ - dz * vY, sy = dz * vX - dx * vZ, sz = dx * vY - dy * vX;
            const l = Math.hypot(sx, sy, sz), w = l > 1e-6 ? (r * (state.solid ? 0.55 : 0.85 + 0.75 * hot) * (1 - i / TRAIL)) / l : 0;
            sx *= w; sy *= w; sz *= w;
            const q = i * 6;
            pos[q] = ax + sx; pos[q + 1] = ay + sy; pos[q + 2] = az + sz; pos[q + 3] = ax - sx; pos[q + 4] = ay - sy; pos[q + 5] = az - sz;
          }
          pa.needsUpdate = true;
        }
      }
      // landing prediction
      if (state.phase !== 'inPlay' || !b.visible) L.active = false;
      else if (state.landing !== undefined) { const s = state.landing; L.active = !!s; if (s) { L.x = s.x; L.z = s.z; L.t = s.t; } }
      else if (!grounded && hv > 2) {
        if (--predictIn <= 0) { acc.x = out.x; acc.y = out.y; acc.z = out.z; predict(acc); predictIn = 5; }
        else L.t = Math.max(0, L.t - dt);
      }
      const ang = Math.atan2(L.x, -L.z), fairSide = L.z < 0 && Math.abs(ang) < Math.PI / 4;
      const inPark = fairSide ? Math.hypot(L.x, L.z) < fenceDistance(ang) - 1 : Math.abs(L.x) < parkHalfWidth(L.z) - 1 && L.z < 50;
      if (!inPark) L.active = false;
      const near = Math.hypot(camera.position.x - L.x, camera.position.y, camera.position.z - L.z) < 26; // under the lens the marker would fill a corner of the screen
      const showL = L.active && !near && L.t > 0.12 && (L.t > 0.7 || inner.visible);
      inner.visible = outer.visible = showL;
      if (showL) {
        const k = clamp(camera.position.distanceTo(inner.position) / 130, 0.8, 2.2);
        inner.position.set(L.x, 0.1, L.z); outer.position.copy(inner.position);
        inner.scale.setScalar(2.4 * k); outer.scale.setScalar((2.8 + Math.min(L.t, 4) * 2.6) * k);
      }
    },
  });
}
