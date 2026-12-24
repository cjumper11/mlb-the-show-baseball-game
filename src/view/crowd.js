// Spectators: real figures in a few poses are photographed into an atlas at start-up, then drawn as one batch of cards.
import * as THREE from 'three';
import { Figure } from './figure.js';
import { lettering } from './kit.js';
import { R } from './body.js';
import { pose } from './poses.js';
import { scenery, smooth } from './util.js';

const SECTIONS = 12, COLS = 8, CW = 96, CH = 192, FW = 4.2, FH = 8.4; // cell size in pixels and in feet
const sit = (o) => pose({ p: [0, 1.72, 0.1], lf: 0.08, rf: [0.38, 0, -1.55], fl: [-0.38, 0, -1.5], rh: [0.42, 2.0, -1.0], lh: [-0.42, 2.0, -1.0], eo: 0.45, ...o });
const up = (o) => pose({ p: [0, 3.1, 0], rf: [0.42, 0, 0], fl: [-0.42, 0, 0.05], eo: 0.7, ...o });
const SEATED = [
  sit({}), sit({ lf: 0.5, rh: [0.25, 2.5, -1.25], lh: [-0.25, 2.5, -1.25], np: -0.1 }), sit({ rh: [0.3, 3.35, -0.85], lh: [-0.5, 2.0, -0.95], ny: 0.35 }), sit({ lf: -0.08, rh: [0.2, 2.7, -0.75], lh: [-0.2, 2.75, -0.78], eo: 0.9 }),
  sit({ ny: -0.6, cy: -0.25, rh: [0.7, 2.15, -0.7] }), sit({ lf: 0.25, rh: [0.15, 2.9, -1.1], lh: [-0.12, 2.9, -1.1], np: 0.35 }), sit({ ny: 0.7, cy: 0.3, lh: [-0.75, 3.0, -0.8] }), sit({ ls: 0.12, rh: [0.5, 3.9, -0.45], lh: [-0.4, 2.05, -1.0] }),
];
const STANDING = [
  up({ rh: [0.75, 6.5, -0.4], lh: [-0.75, 6.4, -0.4] }), up({ rh: [0.2, 4.4, -1.0], lh: [-0.15, 4.4, -1.0] }), up({ rh: [0.6, 6.7, -0.5], lh: [-0.85, 3.2, -0.2] }), up({ rh: [1.3, 6.1, -0.2], lh: [-1.3, 6.1, -0.2] }),
  up({ rh: [0.12, 4.9, -0.95], lh: [-0.12, 4.9, -0.95], cy: 0.3 }), up({ rh: [0.35, 6.2, -0.4], lh: [-0.35, 6.2, -0.4] }), up({ rh: [0.8, 3.4, -0.5], lh: [-0.6, 6.7, -0.4] }), up({ rh: [0.55, 5.2, -0.7], lh: [-0.55, 5.2, -0.7] }),
];

/** Red = lit shirt, green = lit skin, blue = lit trousers and hair, so each card can be tinted. */
function atlas(renderer) {
  const s = new THREE.Scene(), f = new Figure(s), u = f.u;
  s.add(new THREE.AmbientLight('#fff', 1.1)); const k = new THREE.DirectionalLight('#fff', 2.6); k.position.set(-3, 6, -4); s.add(k);
  const rt = new THREE.WebGLRenderTarget(COLS * CW, 2 * CH, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 }), cam = new THREE.OrthographicCamera(FW / 2, -FW / 2, FH - 0.2, -0.2, 0.1, 40);
  cam.position.set(0, 0, -15); cam.lookAt(0, 0, 0); cam.scale.x = 1; cam.updateMatrixWorld();
  cam.left = -FW / 2; cam.right = FW / 2; cam.updateProjectionMatrix();
  const red = [R.jersey, R.cap, R.bill, R.cuff], green = [R.skin, R.under, R.hand, R.eye];
  u.uCol.value.forEach((c, i) => c.setRGB(red.includes(i) ? 0.8 : 0, green.includes(i) ? 0.8 : 0, red.includes(i) || green.includes(i) ? 0 : i === R.hair ? 0.25 : 0.7));
  for (const n of ['uTrim', 'uTrim2', 'uWordC', 'uWordO', 'uNumC', 'uNumO']) u[n].value.setRGB(0.8, 0, 0);
  u.uWord.value = lettering('', ''); u.uPiping.value = 0; u.uDirt.value = 0; f.mesh.frustumCulled = false; f.mesh.receiveShadow = false;
  const old = { t: renderer.getRenderTarget(), tone: renderer.toneMapping, auto: renderer.autoClear, sh: renderer.shadowMap.enabled }, cc = new THREE.Color(), ca = renderer.getClearAlpha(); renderer.getClearColor(cc);
  renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = false; renderer.shadowMap.enabled = false; renderer.setClearColor(0, 0);
  renderer.setRenderTarget(rt); renderer.clear();
  for (let row = 0; row < 2; row++) for (let i = 0; i < COLS; i++) {
    f.kind = i % 3 === 1 ? 'fanCap' : 'fan'; f.lod = -1; f.detail(150, 0, 2); f.size = 0.92 + (i % 4) * 0.03; u.uGirth.value.set(0.02 * (i % 3), 0.05 * (i % 3));
    f.solve((row ? STANDING : SEATED)[i], 0, 0, 0, ((i * 37) % 9 - 4) * 0.07, 'R', false);
    rt.viewport.set(i * CW, row * CH, CW, CH); rt.scissor.copy(rt.viewport); rt.scissorTest = true; renderer.setRenderTarget(rt); renderer.render(s, cam);
  }
  renderer.setRenderTarget(old.t); renderer.toneMapping = old.tone; renderer.autoClear = old.auto; renderer.shadowMap.enabled = old.sh; renderer.setClearColor(cc, ca);
  f.dispose();
  return rt.texture;
}

const SHIRTS = ['#e4e2dc', '#c9ccd2', '#8d1f26', '#a32a2f', '#a32a2f', '#1c2740', '#2b3a5e', '#23262c', '#3b3f47', '#6b7079', '#43607f', '#0e5b66', '#7b6a4c', '#5a2f4a', '#38553c', '#8c7146'];
const TROUSERS = ['#2a3550', '#3a465f', '#1b1d22', '#6b6353', '#4a4c52'];
const SKINS = ['#d9a586', '#c08a66', '#8a5a3c', '#5b3826', '#e3b89a'];

/** seats: x, y, z triples at the feet of each spectator. */
export function createCrowd(renderer, scene, seats) {
  const rnd = scenery(99), count = seats.length / 3, o = new THREE.Object3D(), c = new THREE.Color();
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: atlas(renderer) }, uT: { value: 0 }, uCheer: { value: 0 }, uFog: { value: new THREE.Color('#1d2942') } },
    vertexShader: `attribute vec3 aCloth, aLegs, aSkin; attribute vec2 aRnd; varying vec2 vUv; varying vec3 vA, vB, vC; varying float vF; uniform float uT,uCheer;
      void main(){ vA=aCloth; vB=aSkin; vC=aLegs; float r=aRnd.x; vec3 p=position;
        float on=step(.02+r*.9,uCheer), hop=on*abs(sin(uT*(4.6+r*3.)+r*40.))*smoothstep(.0,.6,uCheer);
        vUv=vec2((uv.x+aRnd.y)/${COLS}.,(uv.y+on)*.5);
        p.y+=hop*.45; p.x+=.05*sin(uT*.6+r*90.)*uv.y; p.z+=.03*sin(uT*.9+r*50.)*uv.y;
        vec4 v=modelViewMatrix*instanceMatrix*vec4(p,1.); vF=1.-exp(v.z*.0007); gl_Position=projectionMatrix*v; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 uFog; varying vec2 vUv; varying vec3 vA, vB, vC; varying float vF;
      void main(){ vec4 t=texture2D(map,vUv); if(t.a<.45) discard; t.rgb/=max(t.a,.5);
        gl_FragColor=vec4((vA*t.r+vB*t.g+vC*t.b)*.92,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb=mix(gl_FragColor.rgb,uFog,vF); }`,
  });
  mat.side = THREE.DoubleSide;
  // sections of the park are separate batches, so those behind the camera cost nothing
  const pick = (l) => l[Math.floor(rnd() * l.length)], sections = Array.from({ length: SECTIONS }, () => []);
  for (let i = 0; i < count; i++) sections[Math.floor(((Math.atan2(seats[i * 3], 60 - seats[i * 3 + 2]) / (2 * Math.PI) + 0.5) * SECTIONS) % SECTIONS)].push(i);
  const batches = sections.filter((l) => l.length).map((order) => {
    const n = order.length, g = new THREE.PlaneGeometry(FW, FH).translate(0, FH / 2 - 0.2, 0), mesh = new THREE.InstancedMesh(g, mat, n), box = new THREE.Box3();
    const cloth = new Float32Array(n * 3), legs = new Float32Array(n * 3), skin = new Float32Array(n * 3), rn = new Float32Array(n * 2);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } // so a lower count thins evenly
    order.forEach((src, i) => {
      const x = seats[src * 3], y = seats[src * 3 + 1], z = seats[src * 3 + 2], k = 0.5 + rnd() * 0.3;
      o.position.set(x, y, z); box.expandByPoint(o.position); o.rotation.y = Math.atan2(-x, -40 - z); o.scale.set((rnd() < 0.5 ? -1 : 1) * (0.94 + rnd() * 0.12), 0.9 + rnd() * 0.14, 1); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
      c.set(pick(SHIRTS)).multiplyScalar(k * 0.8).toArray(cloth, i * 3); c.set(pick(TROUSERS)).multiplyScalar(k).toArray(legs, i * 3); c.set(pick(SKINS)).multiplyScalar(k).toArray(skin, i * 3);
      rn[i * 2] = rnd(); rn[i * 2 + 1] = Math.floor(rnd() * COLS);
    });
    for (const [name, a, k] of [['aCloth', cloth, 3], ['aLegs', legs, 3], ['aSkin', skin, 3], ['aRnd', rn, 2]]) g.setAttribute(name, new THREE.InstancedBufferAttribute(a, k));
    mesh.boundingSphere = box.expandByScalar(9).getBoundingSphere(new THREE.Sphere()); scene.add(mesh);
    return mesh;
  });
  let cheer = 0;
  return {
    count, set(fraction) { for (const m of batches) m.count = Math.floor(m.instanceMatrix.count * fraction); },
    cheer(a) { cheer = Math.max(cheer, a); },
    update(t, dt, still) { cheer = Math.max(0, cheer - dt * 0.16); mat.uniforms.uT.value = still ? 0 : t % 10000; mat.uniforms.uCheer.value = smooth(0, 1, cheer); },
  };
}
