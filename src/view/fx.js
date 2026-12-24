// Small, short-lived effects: dirt puffs, a contact flash and home run fireworks beyond the wall.
import * as THREE from 'three';
import { softDot } from './textures.js';
import { scenery } from './util.js';

export function createFx(scene, reduced) {
  const puffTex = softDot('176,134,96'), puffs = [];
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0 }));
    s.visible = false; s.renderOrder = 5; scene.add(s); puffs.push({ s, t: 1 });
  }
  let next = 0;
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot('255,240,205'), transparent: true, depthWrite: false, depthTest: false, opacity: 0 }));
  flash.renderOrder = 16; flash.visible = false; scene.add(flash);
  let flashT = 1, flashS = 1;

  const rnd = scenery(9), N = 540, BURSTS = 6, dir = new Float32Array(N * 3), seed = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    const y = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - y * y);
    dir[i * 3] = Math.cos(a) * r; dir[i * 3 + 1] = y; dir[i * 3 + 2] = Math.sin(a) * r;
    seed[i * 2] = i % BURSTS; seed[i * 2 + 1] = rnd();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(dir, 3)); g.setAttribute('s', new THREE.BufferAttribute(seed, 2));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 99 }, px: { value: 720 }, cA: { value: new THREE.Color() }, cB: { value: new THREE.Color('#ffe9b0') } },
    vertexShader: `attribute vec2 s; uniform float t,px; uniform vec3 cA,cB; varying vec4 c;
      void main(){ float k=s.x, u=t-k*.42; float life=clamp(u/1.9,0.,1.);
        vec3 o=vec3((k-2.5)*62.+sin(k*9.)*20., 84.+mod(k,3.)*22., -455.+abs(k-2.5)*18.);
        float r=(34.+s.y*13.)*(1.-exp(-u*2.6));
        vec3 p=o+position*r-vec3(0.,1.,0.)*u*u*8.;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); gl_PointSize=px/720.*(6.5-4.*life);
        c=vec4(mix(cB,cA,fract(k*.5)*2.), u<0.?0.:pow(1.-life,1.4)*.85); if(u<0.||life>=1.) gl_Position=vec4(2.,2.,2.,1.); }`,
    fragmentShader: 'varying vec4 c; void main(){ if(length(gl_PointCoord-.5)>.5) discard; gl_FragColor=c;\n#include <colorspace_fragment>\n}',
  });
  const fire = new THREE.Points(g, mat); fire.frustumCulled = false; fire.visible = false; scene.add(fire);

  // bat trail: a ribbon through recent barrel positions, smoothed between frames
  const RN = 10, SUB = 5, SEG = (RN - 1) * SUB + 1, hist = new Float32Array(RN * 6), ribbon = new Float32Array(SEG * 6), fadeA = new Float32Array(SEG * 2), across = new Float32Array(SEG * 2), age = new Float32Array(RN), ri = [];
  for (let i = 0; i < SEG; i++) { across[i * 2 + 1] = 1; if (i < SEG - 1) { const k = i * 2; ri.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } }
  const rg = new THREE.BufferGeometry(), rp = new THREE.BufferAttribute(ribbon, 3).setUsage(THREE.DynamicDrawUsage);
  rg.setAttribute('position', rp); const fa = new THREE.BufferAttribute(fadeA, 1).setUsage(THREE.DynamicDrawUsage); rg.setAttribute('a', fa); rg.setAttribute('e', new THREE.BufferAttribute(across, 1)); rg.setIndex(ri);
  const swoosh = new THREE.Mesh(rg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color('#fff') }, o: { value: 0 }, thin: { value: 0 } },
    vertexShader: 'attribute float a,e; varying float v,w; void main(){ v=a; w=e; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    // brightest where the barrel is fastest, feathered at both edges; thin leaves just a wisp off the end of the bat
    fragmentShader: 'varying float v,w; uniform vec3 c; uniform float o,thin; void main(){ float k=mix(.25+.75*w,pow(w,2.5),thin)*(1.-smoothstep(mix(.9,.7,thin),1.,w)); gl_FragColor=vec4(c,v*k*o);\n#include <colorspace_fragment>\n}',
  }));
  swoosh.frustumCulled = false; swoosh.visible = false; swoosh.renderOrder = 15; scene.add(swoosh);
  let rn = 0, lastT = -1, swooshO = 0, keep = 9;
  const at = (i, j) => hist[Math.max(0, Math.min(rn - 1, i)) * 6 + j];
  function buildRibbon() {
    let tail = rn - 1; while (tail > 1 && age[0] - age[tail - 1] > keep) tail--; // only what the bat has just swept
    for (let s = 0; s < SEG; s++) {
      const f = (s / (SEG - 1)) * tail, i = Math.floor(f), u = f - i, u2 = u * u, u3 = u2 * u;
      fadeA[s * 2] = fadeA[s * 2 + 1] = (1 - s / (SEG - 1)) ** 1.5;
      for (let j = 0; j < 6; j++) {
        const a = at(i - 1, j), b = at(i, j), c = at(i + 1, j), d = at(i + 2, j);
        ribbon[s * 6 + j] = 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (3 * b - a - 3 * c + d) * u3);
      }
    }
    rp.needsUpdate = fa.needsUpdate = true;
  }

  // impact: an expanding ring and a spray of sparks from the point of contact
  const ringM = new THREE.MeshBasicMaterial({ color: '#ffe9a6', transparent: true, depthTest: false, depthWrite: false, opacity: 0, side: THREE.DoubleSide, toneMapped: false });
  const shock = new THREE.Mesh(new THREE.RingGeometry(0.965, 1, 64), ringM); shock.visible = false; shock.renderOrder = 21; scene.add(shock);
  const SN = 64, sd = new Float32Array(SN * 3), ss = new Float32Array(SN);
  for (let i = 0; i < SN; i++) { const a = rnd() * Math.PI * 2, r = 4 + rnd() * 11; sd[i * 3] = Math.cos(a) * r; sd[i * 3 + 1] = Math.sin(a) * r * 0.8 + 2.5; sd[i * 3 + 2] = -rnd() * 14; ss[i] = rnd(); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sd, 3)); sg.setAttribute('s', new THREE.BufferAttribute(ss, 1));
  const sm = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 9 }, px: { value: 720 }, o: { value: new THREE.Vector3() }, n: { value: 1 } },
    vertexShader: `attribute float s; uniform float t,px,n; uniform vec3 o; varying float v;
      void main(){ float u=t/(.28+s*.3); v=u<1.&&s<n?1.-u:0.; vec3 p=o+position*(1.-exp(-t*5.))*.32-vec3(0.,9.*t*t,0.);
        gl_Position=v>0.?projectionMatrix*viewMatrix*vec4(p,1.):vec4(2.,2.,2.,1.); gl_PointSize=px/720.*(2.+4.5*v*s); }`,
    fragmentShader: 'varying float v; void main(){ if(length(gl_PointCoord-.5)>.5) discard; gl_FragColor=vec4(mix(vec3(1.,.55,.15),vec3(1.,.97,.8),v),v);\n#include <colorspace_fragment>\n}',
  });
  const sparks = new THREE.Points(sg, sm); sparks.frustumCulled = false; sparks.visible = false; sparks.renderOrder = 22; scene.add(sparks);
  let shockT = 1, shockS = 1;

  return {
    /** barrel: {on,t,a,b} from the players. Colour tells early, late and on time apart at a glance. */
    swing(barrel, colour, dt, soft = false) { // soft: a faint blur that is gone almost at once, for the replay
      if (barrel.on) {
        if (barrel.t < lastT || lastT < 0) { rn = 0; swoosh.material.uniforms.c.value.set(colour); swoosh.material.uniforms.thin.value = soft ? 1 : 0; keep = soft ? 0.03 : 9; }
        if (barrel.t !== lastT) {
          hist.copyWithin(6, 0, (RN - 1) * 6); age.copyWithin(1, 0, RN - 1); age[0] = barrel.t; rn = Math.min(RN, rn + 1);
          for (let j = 0; j < 3; j++) { hist[j] = barrel.a[j]; hist[3 + j] = barrel.b[j]; }
        }
        lastT = barrel.t; swooshO = soft ? 0.6 * Math.max(0, 1 - Math.max(0, barrel.t - 0.2) / 0.1) : 0.8;
      } else { lastT = -1; swooshO = Math.max(0, swooshO - dt / 0.16); }
      swoosh.visible = swooshO > 0 && rn > 1;
      if (swoosh.visible) { swoosh.material.uniforms.o.value = swooshO; buildRibbon(); }
    },
    /** power 0..1; real time, so it plays through the freeze */
    impact(x, y, z, power, ring = true, colour = '#ffe9a6') {
      if (reduced) return;
      shockT = ring ? 0 : 1; shockS = 0.8 + power * 2.4; shock.position.set(x, y, z); shock.visible = ring; ringM.color.set(colour);
      sm.uniforms.t.value = 0; sm.uniforms.n.value = 0.25 + power * 0.75; sm.uniforms.o.value.set(x, y, z); sparks.visible = true;
    },
    /** Puts the flash, ring and sparks of this contact where bat and ball are drawn meeting. */
    move(p) { flash.position.copy(p); shock.position.copy(p); sm.uniforms.o.value.copy(p); },
    puff(x, z, size = 1) { const p = puffs[next++ % puffs.length]; p.t = 0; p.k = size; p.s.position.set(x, 0.5, z); p.s.visible = true; },
    contact(x, y, z, q) { if (reduced) return; flashT = 0; flashS = 0.5 + q * 1.4; flash.position.set(x, y, z); flash.visible = true; },
    fireworks(color) { if (reduced) return; mat.uniforms.t.value = 0; mat.uniforms.cA.value.set(color).lerp(new THREE.Color('#ffffff'), 0.25); fire.visible = true; },
    reset() { fire.visible = shock.visible = sparks.visible = swoosh.visible = false; shockT = 1; rn = 0; lastT = -1; swooshO = 0; mat.uniforms.t.value = 99; flash.visible = false; for (const p of puffs) { p.t = 1; p.s.visible = false; } },
    resize(h) { mat.uniforms.px.value = sm.uniforms.px.value = h; },
    update(dt) {
      for (const p of puffs) if (p.t < 1) { p.t = Math.min(1, p.t + dt / 0.55); p.s.scale.setScalar((1 + p.t * 3) * p.k); p.s.position.y = 0.4 + p.t * 0.8; p.s.material.opacity = 0.5 * (1 - p.t); p.s.visible = p.t < 1; }
      if (flashT < 1) { flashT = Math.min(1, flashT + dt / 0.12); flash.scale.setScalar(flashS * (0.6 + flashT)); flash.material.opacity = 0.75 * (1 - flashT); flash.visible = flashT < 1; }
      if (shockT < 1) { shockT = Math.min(1, shockT + dt / 0.3); const e = 1 - (1 - shockT) ** 3; shock.scale.setScalar(0.15 + e * shockS); ringM.opacity = 0.9 * (1 - shockT); shock.visible = shockT < 1; }
      if (sparks.visible) { sm.uniforms.t.value += dt; if (sm.uniforms.t.value > 0.6) sparks.visible = false; }
      if (fire.visible) { mat.uniforms.t.value += dt; if (mat.uniforms.t.value > 4.8) fire.visible = false; }
    },
  };
}
