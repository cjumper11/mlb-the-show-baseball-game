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

  return {
    puff(x, z, size = 1) { const p = puffs[next++ % puffs.length]; p.t = 0; p.k = size; p.s.position.set(x, 0.5, z); p.s.visible = true; },
    contact(x, y, z, q) { if (reduced) return; flashT = 0; flashS = 0.5 + q * 1.4; flash.position.set(x, y, z); flash.visible = true; },
    fireworks(color) { if (reduced) return; mat.uniforms.t.value = 0; mat.uniforms.cA.value.set(color).lerp(new THREE.Color('#ffffff'), 0.25); fire.visible = true; },
    reset() { fire.visible = false; mat.uniforms.t.value = 99; flash.visible = false; for (const p of puffs) { p.t = 1; p.s.visible = false; } },
    resize(h) { mat.uniforms.px.value = h; },
    update(dt) {
      for (const p of puffs) if (p.t < 1) { p.t = Math.min(1, p.t + dt / 0.55); p.s.scale.setScalar((1 + p.t * 3) * p.k); p.s.position.y = 0.4 + p.t * 0.8; p.s.material.opacity = 0.5 * (1 - p.t); p.s.visible = p.t < 1; }
      if (flashT < 1) { flashT = Math.min(1, flashT + dt / 0.12); flash.scale.setScalar(flashS * (0.6 + flashT)); flash.material.opacity = 0.75 * (1 - flashT); flash.visible = flashT < 1; }
      if (fire.visible) { mat.uniforms.t.value += dt; if (mat.uniforms.t.value > 4.8) fire.visible = false; }
    },
  };
}
