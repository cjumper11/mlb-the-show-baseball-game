// Body-part geometry and the instanced pools that draw every player in about a dozen draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { playerShadow } from './textures.js';

const mask = (g, v) => {
  g = g.index ? g.toNonIndexed() : g;
  g.deleteAttribute('uv');
  g.setAttribute('aMask', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1));
  return g;
};
const lathe = (profile, seg = 12, v = 0) => mask(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg), v);
const merge = (...g) => mergeGeometries(g);

function geometries() {
  const G = {};
  // limbs run along +y from 0 to 1 and are stretched to length; radii are in feet
  G.sleeve = merge(
    lathe([[0, -0.1], [0.16, -0.07], [0.235, 0.06], [0.23, 0.35], [0.215, 0.62], [0.222, 0.76]]),
    lathe([[0.226, 0.76], [0.23, 0.815], [0.14, 0.82]], 12, 1));
  G.arm = lathe([[0.1, 0.3], [0.15, 0.6], [0.142, 0.9], [0.138, 1.02], [0, 1.1]], 10);
  G.forearm = merge(lathe([[0, -0.05], [0.135, 0.0], [0.15, 0.2], [0.125, 0.6], [0.1, 0.88]]), lathe([[0.112, 0.86], [0.115, 0.97], [0.0, 1.0]], 10, 1));
  const stripe = (a) => mask(new THREE.LatheGeometry([[0.3, 0.0], [0.333, 0.08], [0.318, 0.4], [0.263, 0.8], [0.233, 1.0]].map(([r, y]) => new THREE.Vector2(r, y)), 2, a - 0.13, 0.26), 1);
  G.thigh = merge(lathe([[0, -0.12], [0.24, -0.06], [0.325, 0.08], [0.31, 0.4], [0.255, 0.8], [0.225, 1.0], [0.12, 1.08], [0, 1.1]]),
    stripe(Math.PI / 2), stripe(-Math.PI / 2));
  G.shin = merge(lathe([[0, -0.08], [0.2, -0.03], [0.225, 0.12], [0.225, 0.34], [0.2, 0.46], [0.16, 0.47]]),
    lathe([[0.175, 0.44], [0.172, 0.6], [0.125, 0.85], [0.12, 1.02]], 12, 1));
  const chest = lathe([[0.37, -0.02], [0.415, 0.04], [0.49, 0.3], [0.6, 0.68], [0.62, 0.86], [0.5, 1.0], [0.27, 1.09], [0.2, 1.13]], 18).scale(1.12, 1.85, 0.68);
  const strip = [], front = [[-0.12, -0.315], [0.3, -0.345], [0.9, -0.372], [1.3, -0.418], [1.62, -0.425], [1.86, -0.345], [2.0, -0.2]];
  for (let i = 0; i < front.length - 1; i++) for (const x of [-0.1, 0.1]) {
    const [y0, z0] = front[i], [y1, z1] = front[i + 1], len = Math.hypot(y1 - y0, z1 - z0);
    strip.push(mask(new THREE.BoxGeometry(0.035, len, 0.03).rotateX(Math.atan2(z1 - z0, y1 - y0)).translate(x, (y0 + y1) / 2, (z0 + z1) / 2), 1));
  }
  G.torso = merge(chest, ...strip, lathe([[0.215, 1.07], [0.225, 1.12], [0.17, 1.13]], 14, 1).scale(1.12, 1.85, 0.85));
  G.pelvis = merge(lathe([[0, -0.42], [0.3, -0.36], [0.44, -0.1], [0.44, 0.16], [0.42, 0.2]], 16).scale(1.08, 1, 0.76),
    lathe([[0.425, 0.13], [0.43, 0.24], [0.3, 0.25]], 16, 1).scale(1.09, 1, 0.78));
  // head faces -z, origin at its centre; mask = dark features
  const eye = (x) => mask(new THREE.SphereGeometry(0.043, 6, 5).translate(x, 0.02, -0.352), 1);
  const brow = (x) => mask(new THREE.BoxGeometry(0.13, 0.028, 0.03).translate(x, 0.1, -0.355), 1);
  G.head = merge(mask(new THREE.SphereGeometry(0.37, 16, 12).scale(0.9, 1.1, 1), 0), mask(new THREE.SphereGeometry(0.19, 10, 8).scale(1.1, 0.75, 1).translate(0, -0.235, -0.125), 0),
    mask(new THREE.SphereGeometry(0.06, 6, 5).scale(0.8, 1.2, 1).translate(0, -0.05, -0.375), 0),
    mask(new THREE.SphereGeometry(0.08, 6, 5).scale(0.4, 1, 0.8).translate(0.335, -0.02, 0.02), 0), mask(new THREE.SphereGeometry(0.08, 6, 5).scale(0.4, 1, 0.8).translate(-0.335, -0.02, 0.02), 0),
    eye(0.13), eye(-0.13), brow(0.13), brow(-0.13),
    mask(new THREE.SphereGeometry(0.378, 12, 8, -0.1, Math.PI + 0.2, Math.PI * 0.3, Math.PI * 0.34).scale(0.92, 1.08, 1).translate(0, 0, 0.008), 1));
  G.neck = lathe([[0.19, 0], [0.165, 0.5], [0.16, 1]], 10);
  const dome = (r) => new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const brim = (w, d) => { // curved bill
    const g = new THREE.CylinderGeometry(1, 1, 0.045, 18, 1, false, Math.PI / 2, Math.PI).toNonIndexed();
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) * w, z = p.getZ(i) * d; p.setXYZ(i, x, p.getY(i) - 1.1 * x * x + z * 0.12, z); }
    g.computeVertexNormals();
    return g;
  };
  G.cap = merge(mask(dome(0.395).scale(0.92, 0.98, 1.02).translate(0, 0.1, 0), 0), mask(brim(0.31, 0.4).translate(0, 0.12, -0.32), 1),
    mask(new THREE.SphereGeometry(0.04, 6, 4).translate(0, 0.49, 0), 1), mask(new THREE.BoxGeometry(0.17, 0.17, 0.04).rotateZ(0.785).rotateX(-0.35).translate(0, 0.29, -0.365), 1));
  G.helmet = merge(mask(dome(0.44).scale(0.94, 0.98, 1.04).translate(0, 0.08, 0), 0), mask(brim(0.33, 0.3).translate(0, 0.1, -0.34), 1),
    mask(new THREE.CylinderGeometry(0.425, 0.37, 0.36, 16, 1, true, -Math.PI * 0.62, Math.PI * 1.24).scale(0.95, 1, 1.04).translate(0, -0.09, 0), 0),
    mask(new THREE.BoxGeometry(0.17, 0.17, 0.04).rotateZ(0.785).rotateX(-0.35).translate(0, 0.29, -0.405), 1));
  const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) => mask(new THREE.SphereGeometry(r, 8, 6).scale(sx, sy, sz).translate(x, y, z), 0);
  G.hand = ball(0.135, 0, 0.1, 0, 0.9, 1.25, 0.7);
  // glove extends along +y, pocket faces -z
  G.glove = merge(ball(0.29, 0, 0.22, 0.03, 1, 1, 0.55), ball(0.11, -0.2, 0.55, -0.03, 0.8, 2.2, 0.8), ball(0.11, -0.05, 0.62, -0.02, 0.8, 2.3, 0.8), ball(0.11, 0.1, 0.6, -0.02, 0.8, 2.2, 0.8),
    ball(0.1, 0.3, 0.33, -0.09, 0.9, 2.1, 0.9), mask(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 10).rotateX(Math.PI / 2).translate(0.02, 0.26, -0.13), 1));
  G.shoe = merge(ball(0.2, 0, 0.17, 0.06, 0.8, 0.85, 1.1), ball(0.2, 0, 0.12, -0.26, 0.78, 0.6, 1.3), mask(new THREE.BoxGeometry(0.22, 0.045, 0.7).translate(0, 0.022, -0.14), 1));
  G.bat = merge(lathe([[0, 0], [0.085, 0.01], [0.085, 0.06], [0.05, 0.1], [0.05, 0.75], [0.07, 1.2], [0.115, 1.75], [0.128, 2.3], [0.12, 2.68], [0.07, 2.76], [0, 2.75]], 12),
    lathe([[0.056, 0.1], [0.056, 0.95]], 10, 1));
  return G;
}

/** Slots each figure uses in every pool. */
const PER = { sleeve: 2, arm: 2, forearm: 2, thigh: 2, shin: 2, torso: 1, pelvis: 1, head: 1, neck: 1, cap: 1, helmet: 1, hand: 2, glove: 1, shoe: 2, bat: 1 };

export function createPools(scene, maxFigures) {
  const pools = {};
  const material = new THREE.MeshLambertMaterial();
  material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aMask; attribute vec3 aTrim; attribute float aFade; varying float vMask; varying vec3 vTrim; varying float vFade;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMask=aMask; vTrim=aTrim; vFade=aFade;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vMask; varying vec3 vTrim; varying float vFade;
      float bayer2(vec2 a){ a=floor(a); return fract(a.x/2.+a.y*a.y*.75); }
      float bayer4(vec2 a){ return bayer2(.5*a)*.25+bayer2(a); }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nif(vFade<.99 && bayer4(gl_FragCoord.xy)>=vFade) discard;\ndiffuseColor.rgb=mix(diffuseColor.rgb,vTrim,step(.5,vMask));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb*.10*pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),2.);');
  };
  const G = geometries(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (const name in PER) {
    const n = PER[name] * maxFigures, g = G[name];
    const mesh = new THREE.InstancedMesh(g, material, n);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
    const trim = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    const fd = new THREE.InstancedBufferAttribute(new Float32Array(n).fill(1), 1);
    g.setAttribute('aTrim', trim); g.setAttribute('aFade', fd);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < n; i++) mesh.setMatrixAt(i, zero);
    mesh.frustumCulled = false;
    scene.add(mesh);
    pools[name] = { mesh, per: PER[name], m: mesh.instanceMatrix.array, col: mesh.instanceColor, trim, fade: fd };
  }
  const sg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const shadow = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ map: playerShadow(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -10 }), maxFigures);
  for (let i = 0; i < maxFigures; i++) shadow.setMatrixAt(i, zero);
  shadow.frustumCulled = false; shadow.renderOrder = 1;
  scene.add(shadow);
  pools.shadow = { mesh: shadow, per: 1, m: shadow.instanceMatrix.array };
  return {
    pools,
    flush() { for (const k in pools) pools[k].mesh.instanceMatrix.needsUpdate = true; },
  };
}
