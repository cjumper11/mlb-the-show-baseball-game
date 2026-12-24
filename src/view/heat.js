// The hitter's hot and cold spots, tinted inside the strike zone while the user is on the mound. One mesh, one draw call.
import * as THREE from 'three';
import { damp } from './util.js';

const HOT = new THREE.Color('#ff4a3d'), COLD = new THREE.Color('#1f6dff');

export function createHeat(scene, ZONE) {
  const w = (ZONE.right - ZONE.left) / 3, h = (ZONE.top - ZONE.bottom) / 3, pos = [], idx = [], col = new Float32Array(9 * 4 * 4);
  for (let i = 0; i < 9; i++) {
    const x = ZONE.left + w * (i % 3 + 0.03), y = ZONE.top - h * (Math.floor(i / 3) + 0.03), x1 = x + w * 0.94, y1 = y - h * 0.94, v = i * 4;
    pos.push(x, y, 0, x1, y, 0, x1, y1, 0, x, y1, 0); idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
  }
  const geo = new THREE.BufferGeometry(); geo.setIndex(idx);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 4; mesh.visible = false; mesh.frustumCulled = false; scene.add(mesh);
  let k = 0, shown = null;
  return {
    update(s, dt, atPlate) {
      const on = !!s.heat && atPlate && (s.phase === 'prePitch' || s.phase === 'windup');
      k = damp(k, on ? 1 : 0, 9, dt); mesh.visible = k > 0.02 && (on || !!shown); mat.opacity = k;
      if (!on || shown === s.heat) return;
      shown = s.heat;
      for (let i = 0; i < 9; i++) {
        const v = shown[Math.floor(i / 3)][i % 3], c = v > 0 ? HOT : COLD, a = Math.max(0, Math.abs(v) - 0.15) * 0.5; // near-neutral cells stay clear
        for (let j = 0; j < 4; j++) col.set([c.r, c.g, c.b, a], (i * 4 + j) * 4);
      }
      geo.attributes.color.needsUpdate = true;
    },
  };
}
