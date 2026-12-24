// Aids drawn on the plate plane: strike zone, contact circle, pitching target, result marks.
import * as THREE from 'three';
import { callMark } from './textures.js';
import { damp } from './util.js';

const over = (o, order) => { o.renderOrder = order; o.material.depthTest = false; o.material.depthWrite = false; o.material.transparent = true; return o; };
const flat = (color, opacity = 1) => new THREE.MeshBasicMaterial({ toneMapped: false, color, opacity, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide });

export function createZone(scene, ZONE) {
  const g = new THREE.Group(); scene.add(g);
  const x0 = ZONE.left ?? ZONE.xMin ?? -0.83, x1 = ZONE.right ?? ZONE.xMax ?? 0.83, y0 = ZONE.bottom ?? ZONE.yMin ?? 1.5, y1 = ZONE.top ?? ZONE.yMax ?? 3.5;
  const w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const bar = (bw, bh, x, y, mat, order) => { const m = over(new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), mat), order); m.position.set(x, y, 0); g.add(m); };
  const edge = flat('#f4f7fb', 0.9), dark = flat('#050a14', 0.45), thin = flat('#dfe8f5', 0.2), T = 0.028;
  for (const [t, m, o] of [[T * 2.6, dark, 5], [T, edge, 6]]) {
    bar(w + t, t, cx, y0, m, o); bar(w + t, t, cx, y1, m, o); bar(t, h + t, x0, cy, m, o); bar(t, h + t, x1, cy, m, o);
  }
  for (const k of [1 / 3, 2 / 3]) { bar(0.012, h, x0 + w * k, cy, thin, 5); bar(w, 0.012, cx, y0 + h * k, thin, 5); }

  // contact circle (batting)
  const pci = new THREE.Group(); g.add(pci);
  const ring = (a, b, mat, o, seg = 64) => { const m = over(new THREE.Mesh(new THREE.RingGeometry(a, b, seg), mat), o); return m; };
  const gold = flat('#ffd451', 1), rimDark = flat('#070c16', 0.6), goldSoft = flat('#ffd451', 0.09);
  const outer = new THREE.Group(); pci.add(outer);
  outer.add(over(new THREE.Mesh(new THREE.CircleGeometry(1, 48), goldSoft), 7), ring(0.9, 1.05, rimDark, 8), ring(0.935, 1.0, gold, 9));
  for (let i = 0; i < 4; i++) { const t = over(new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.05), gold), 9); t.position.set(Math.cos(i * Math.PI / 2) * 0.88, Math.sin(i * Math.PI / 2) * 0.88, 0); t.rotation.z = i * Math.PI / 2; outer.add(t); }
  const power = new THREE.Group(); outer.add(power);
  for (let i = 0; i < 8; i++) { const m = over(new THREE.Mesh(new THREE.RingGeometry(0.7, 0.735, 8, 1, i * Math.PI / 4 + 0.12, 0.5), flat('#ffd451', 0.5)), 9); power.add(m); }
  pci.add(ring(0, 0.05, rimDark, 9, 20), ring(0, 0.032, gold, 10, 20));

  // pitching target: a diamond, so it cannot be confused with the contact circle
  const aim = new THREE.Group(); g.add(aim);
  const mint = flat('#7ff0d0', 1);
  aim.add(ring(0.2, 0.28, rimDark, 8, 4), ring(0.215, 0.255, mint, 9, 4), ring(0, 0.035, mint, 10, 16));
  for (let i = 0; i < 4; i++) { const t = over(new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.028), mint), 9); t.position.set(Math.cos(i * Math.PI / 2) * 0.35, Math.sin(i * Math.PI / 2) * 0.35, 0); t.rotation.z = i * Math.PI / 2; aim.add(t); }

  // rookie and veteran aid: a cross-hair where the pitch will cross; on rookie a ring closes on it at the moment to swing
  const guide = new THREE.Group(); g.add(guide); guide.visible = false;
  const cue = flat('#ffffff', 0.9), cueRing = flat('#ffffff', 0.9), closing = ring(0.94, 1, cueRing, 11);
  for (const a of [0, Math.PI / 2]) { const m = over(new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.035), cue), 11); m.rotation.z = a; guide.add(m); }
  guide.add(ring(0.17, 0.2, cue, 11, 32), closing);

  // where the last pitch crossed
  const marks = {};
  for (const k of ['strike', 'ball', 'foul']) { marks[k] = over(new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ map: callMark(k), toneMapped: false })), 12); marks[k].visible = false; g.add(marks[k]); }
  let markT = 0, live = null, show = 0;

  return {
    showCall(kind, x, y) { this.clearCall(); live = marks[kind]; if (live && Number.isFinite(x)) { live.position.set(x, y, 0); live.visible = true; markT = 0; } },
    clearCall() { if (live) live.visible = false; live = null; },
    update(state, dt, atPlate) {
      show = atPlate ? damp(show, 1, 12, dt) : 0;
      g.visible = show > 0.02;
      if (!g.visible) return;
      edge.opacity = 0.9 * show; dark.opacity = 0.45 * show; thin.opacity = 0.2 * show;
      const bat = state.userRole === 'bat', live2 = state.phase === 'prePitch' || state.phase === 'windup' || state.phase === 'pitch';
      const swung = bat && !!state.swing && state.phase === 'result'; // leave the circle up, so a miss can be compared with the ball
      pci.visible = bat && (live2 || swung); aim.visible = !bat && live2;
      if (pci.visible) { pci.position.set(state.pci.x, state.pci.y, 0); outer.scale.setScalar(state.pci.r || 0.5); }
      const gd = state.guide; guide.visible = bat && !!gd && state.phase === 'pitch' && !state.swing;
      if (guide.visible) {
        guide.position.set(gd.x, gd.y, 0); closing.visible = gd.timing;
        const now = gd.timing && gd.k > 0.93; cue.color.set(now ? '#ffd451' : '#ffffff'); cueRing.color.copy(cue.color); cue.opacity = gd.timing ? 0.9 : 0.55;
        closing.scale.setScalar(0.2 + (1 - gd.k) * 0.95);
      }
      if (aim.visible) aim.position.set(state.pitchSel.aimX, state.pitchSel.aimY, 0);
      if (live) { markT += dt; const k = 1 + 0.5 * Math.exp(-markT * 14); live.scale.setScalar(k); }
    },
  };
}
