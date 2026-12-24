// The hitter's hot and cold spots, tinted inside the strike zone while the user is on the mound.
import * as THREE from 'three';
import { damp } from './util.js';

export function createHeat(scene, ZONE) {
  const g = new THREE.Group(), w = (ZONE.right - ZONE.left) / 3, h = (ZONE.top - ZONE.bottom) / 3, cells = []; scene.add(g); g.visible = false;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.94, h * 0.95), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    m.position.set(ZONE.left + w * (c + 0.5), ZONE.top - h * (r + 0.5), 0); m.renderOrder = 4; g.add(m); cells.push(m);
  }
  let k = 0, shown = null;
  return {
    update(s, dt, atPlate) {
      const on = !!s.heat && atPlate && (s.phase === 'prePitch' || s.phase === 'windup');
      k = damp(k, on ? 1 : 0, 9, dt); g.visible = k > 0.02 && !!shown || on;
      if (on && shown !== s.heat) { shown = s.heat; for (let i = 0; i < 9; i++) cells[i].material.color.set(shown[Math.floor(i / 3)][i % 3] > 0 ? '#ff4a3d' : '#1f6dff'); }
      if (g.visible) for (let i = 0; i < 9; i++) cells[i].material.opacity = Math.max(0, Math.abs(shown[Math.floor(i / 3)][i % 3]) - 0.15) * 0.5 * k; // near-neutral cells stay clear
    },
  };
}
