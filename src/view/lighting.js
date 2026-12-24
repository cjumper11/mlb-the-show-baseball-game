// Night-game light rig: an environment map of the lit stadium for ambient and reflections, plus tower lights that cast shadows.
import * as THREE from 'three';

const RIG = [ // direction towards the lamps, colour, strength
  [[-120, 150, 95], '#fff1da', 3.0], [[165, 150, 40], '#eef3ff', 1.35], [[70, 135, -240], '#e2ebff', 1.9],
];

function environment(renderer) {
  const s = new THREE.Scene(), add = (g, c, k, f) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); f?.(m); s.add(m); return m; };
  add(new THREE.SphereGeometry(90, 24, 12), '#1b2740', 1.0);
  add(new THREE.CircleGeometry(88, 32).rotateX(-Math.PI / 2), '#4a6a38', 1.15, (m) => { m.position.y = -2; });
  add(new THREE.CircleGeometry(12, 24).rotateX(-Math.PI / 2), '#a06a44', 1.3, (m) => { m.position.y = -1.9; });
  add(new THREE.CylinderGeometry(80, 70, 22, 32, 1, true), '#33415e', 0.9, (m) => { m.position.y = 8; });
  for (const [x, y, z] of [[-60, 42, -40], [60, 42, -40], [-43, 42, -72], [43, 42, -72], [-52, 42, 0], [52, 42, 0], [-34, 44, 50], [34, 44, 50]]) add(new THREE.PlaneGeometry(15, 7), '#fff8ec', 34, (m) => { m.position.set(x, y, z); m.lookAt(0, 0, -10); });
  const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(s, 0.012, 0.5, 200);
  pm.dispose(); s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return rt.texture;
}

export function createLighting(renderer, scene) {
  scene.environment = environment(renderer); scene.environmentIntensity = 0.5;
  scene.add(new THREE.HemisphereLight('#a9bce0', '#5c5140', 0.22));
  const lights = RIG.map(([d, c, k]) => {
    const l = new THREE.DirectionalLight(c, k); l.userData.d = new THREE.Vector3(...d).normalize();
    l.shadow.bias = -0.0006; l.shadow.normalBias = 0.035; l.shadow.radius = 2.2; l.shadow.camera.near = 40; l.shadow.camera.far = 420;
    scene.add(l, l.target); return l;
  });
  renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), P = new THREE.Vector3(); let half = 0, live = 0, plan = null;
  return {
    lights,
    /** sizes: shadow map size per light, 0 = no shadow. Changing the number of casters recompiles shaders. */
    setShadows(sizes) {
      live = 0;
      lights.forEach((l, i) => {
        const n = sizes[i] ?? 0; l.castShadow = n > 0; if (n) live++;
        if (n && l.shadow.mapSize.x !== n) { l.shadow.mapSize.set(n, n); l.shadow.map?.dispose(); l.shadow.map = null; }
      });
      renderer.shadowMap.enabled = live > 0; half = 0;
    },
    get shadows() { return live > 0; },
    /** Builds the shaders another set of shadows would need, one per call, so switching to it later costs nothing. True when done. */
    rehearse(sizes, camera) {
      const key = sizes.map((n) => +(n > 0)).join('');
      if (!plan || plan.key !== key) { const seen = new Set(), list = []; scene.traverse((o) => { const m = o.material; if (m && !Array.isArray(m) && m.lights !== false && !seen.has(m) && m.isMeshStandardMaterial) { seen.add(m); list.push(o); } }); plan = { key, list, i: 0, j: 0, known: new Set(renderer.info.programs) }; }
      if (plan.i < plan.list.length) {
        const cast = lights.map((l) => l.castShadow), on = renderer.shadowMap.enabled, before = renderer.info.programs.length;
        lights.forEach((l, i) => { l.castShadow = (sizes[i] ?? 0) > 0; }); renderer.shadowMap.enabled = sizes.some((n) => n > 0);
        while (plan.i < plan.list.length && renderer.info.programs.length === before) { const o = plan.list[plan.i++], kids = o.children; o.children = []; renderer.compile(o, camera, scene); o.children = kids; }
        lights.forEach((l, i) => { l.castShadow = cast[i]; }); renderer.shadowMap.enabled = on;
        return false;
      }
      plan.fresh ??= renderer.info.programs.filter((p) => !plan.known.has(p));
      const p = plan.fresh[plan.j]; if (!p) return true;
      if (p.isReady()) { p.getUniforms(); p.getAttributes(); plan.j++; }
      return false;
    },
    /** Keep the shadow maps on the part of the park being watched: centre on the ground and half-width in feet. */
    aim(x, z, r) {
      if (!live) return;
      const resize = Math.abs(r - half) > half * 0.08; if (resize) half = r;
      for (const l of lights) {
        if (!l.castShadow) { if (resize) { l.position.copy(l.userData.d).multiplyScalar(200); } continue; }
        const c = l.shadow.camera, d = l.userData.d;
        if (resize) { c.left = c.bottom = -half; c.right = c.top = half; c.updateProjectionMatrix(); }
        // move in whole texels, so edges do not crawl while the camera travels
        X.set(d.z, 0, -d.x).normalize(); Y.crossVectors(d, X); P.set(x, 0, z);
        const step = (2 * half) / l.shadow.mapSize.x, a = Math.round(P.dot(X) / step) * step, b = Math.round(P.dot(Y) / step) * step, k = P.dot(d);
        l.target.position.copy(X).multiplyScalar(a).addScaledVector(Y, b).addScaledVector(d, k); l.position.copy(l.target.position).addScaledVector(d, 220);
        l.target.updateMatrixWorld();
      }
      renderer.shadowMap.needsUpdate = true;
    },
    init() { for (const l of lights) l.position.copy(l.userData.d).multiplyScalar(200); },
  };
}
