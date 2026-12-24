// Playing surface. Grass, dirt and chalk are computed in one shader so lines stay crisp at any distance.
import * as THREE from 'three';

const MOUND_H = 0.83, MOUND_Z = -59, MOUND_R = 9;
export function moundHeight(x, z) {
  const d = Math.hypot(x, z - MOUND_Z);
  if (d >= MOUND_R) return 0;
  const t = Math.min(1, Math.max(0, (MOUND_R - d) / (MOUND_R - 2.4)));
  return MOUND_H * t * t * (3 - 2 * t);
}

const vert = `varying vec2 vP; varying vec3 vN;
void main(){ vec4 w = modelMatrix*vec4(position,1.); vP = w.xz; vN = normal; gl_Position = projectionMatrix*viewMatrix*w; }`;

const frag = `
varying vec2 vP; varying vec3 vN;
uniform vec3 uGrassA, uGrassB, uDirt, uDirtB, uChalk;
uniform float uDetail;
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float box(vec2 p, vec2 h){ vec2 d=abs(p)-h; return max(d.x,d.y); }
float fill(float d){ return clamp(.5 - d/max(fwidth(d),1e-4), 0., 1.); }
float stripe(float v){ float w = fwidth(v)*1.2+.015; float t = abs(fract(v)-.5)*2.; return smoothstep(.5-w,.5+w,t); }
void main(){
  vec2 p = vP;
  vec2 q = vec2(p.x-p.y, -p.x-p.y)*.70710678;      // q.x runs to first base, q.y to third
  float far = length(fwidth(p));
  float detail = uDetail*clamp(1.-far*1.4,0.,1.);
  float coarse = noise(p*.045)*.6 + noise(p*.16)*.4;
  float outf = step(95., length(p-vec2(0.,-60.5)));
  // mown pattern: diagonal checks in the outfield, straight bands in the infield
  float s = outf > .5 ? stripe(q.x/36.)*.55 + stripe(q.y/36.)*.45 : stripe(p.x/15.);
  vec3 grass = mix(uGrassA,uGrassB,s) * (.92+.16*coarse);
  grass *= 1. + detail*(noise(p*vec2(9.,5.))-.5)*.22;
  vec3 dirt = mix(uDirt,uDirtB,noise(p*.35)*.65+coarse*.35);
  dirt *= 1. + detail*((h21(floor(p*16.))-.5)*.10 + (noise(p*6.)-.5)*.16);
  dirt *= 1. + detail*.05*sin(p.x*7.+noise(p*.8)*3.);

  float arc = length(p-vec2(0.,-60.5))-95.;
  float skin = max(arc, max(-q.x-3.2, -q.y-3.2));
  float d1 = box(q-vec2(45.,45.), vec2(41.8));
  vec2 b1=vec2(63.6,-63.6), b2=vec2(0.,-127.3);
  float cut = min(length(vec2(abs(p.x),p.y)-b1), length(p-b2))-13.;
  float inGrass = max(d1, -cut);
  float dm = fill(skin)*(1.-fill(inGrass));
  dm = max(dm, fill(length(p)-13.));
  dm = max(dm, fill(length(p-vec2(0.,-59.))-9.));
  dm = max(dm, fill(length(vec2(abs(p.x)-37.,p.y-8.))-5.));
  vec3 c = mix(grass,dirt,dm);
  // darker rim where grass meets dirt
  float edge = min(min(abs(length(p)-13.),abs(length(p-vec2(0.,-59.))-9.)),abs(skin));
  c *= 1. - .14*smoothstep(.55,0.,edge)*step(1.,dm+.99);

  float chalk = 0.;
  float wob = detail*.06*(noise(p*3.)-.5);
  chalk = max(chalk, fill(abs(q.y)-.19+wob)*step(3.6,q.x)*step(q.x,329.));
  chalk = max(chalk, fill(abs(q.x)-.19+wob)*step(3.6,q.y)*step(q.y,329.));
  vec2 bb = vec2(abs(p.x)-3.2, p.y);
  float bx = abs(box(bb,vec2(2.,3.)))-.15+wob;
  chalk = max(chalk, fill(bx)*.92);
  vec2 cb = vec2(abs(p.x)-1.8, p.y-5.5);
  chalk = max(chalk, fill(abs(box(cb,vec2(.12,2.4)))-.06)*.8);
  float rl = fill(abs(q.y+3.)-.13)*step(45.,q.x)*step(q.x,90.);
  chalk = max(chalk, rl);
  chalk *= .93-.16*detail*noise(p*8.);
  c = mix(c, uChalk, chalk);
  // home plate
  float pl = max(box(p-vec2(0.,-.02), vec2(.71,.70)), dot(vec2(abs(p.x),p.y), vec2(.7071))-.5);
  c = mix(c, vec3(.0,.0,.0)+uDirt*.25, fill(pl-.09)*.8);
  c = mix(c, uChalk*1.08, fill(pl));
  // lighting: bright infield falling off gently, mound shaded by slope
  float r = length(p-vec2(0.,-110.));
  c *= 1.08 - .34*smoothstep(90.,330.,r);
  c *= .55+.45*dot(normalize(vN), normalize(vec3(.35,.85,.45)))*1.1;
  gl_FragColor = vec4(c,1.);
  #include <colorspace_fragment>
}`;

export function createField(scene, fenceDistance, bases) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag,
    uniforms: {
      uGrassA: { value: new THREE.Color('#2c6a34') }, uGrassB: { value: new THREE.Color('#3d8340') },
      uDirt: { value: new THREE.Color('#9a6540') }, uDirtB: { value: new THREE.Color('#ae7850') },
      uChalk: { value: new THREE.Color('#e4e6e2') }, uDetail: { value: 1 },
    },
  });
  const plane = new THREE.PlaneGeometry(900, 760).rotateX(-Math.PI / 2).translate(0, 0, -260);
  scene.add(new THREE.Mesh(plane, mat));

  const pos = [], nor = [], idx = [], rings = 14, seg = 40;
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= seg; j++) {
    const r = (MOUND_R * i) / rings, a = (j / seg) * Math.PI * 2;
    const x = Math.cos(a) * r, z = MOUND_Z + Math.sin(a) * r, e = 0.05;
    pos.push(x, moundHeight(x, z) + 0.015, z);
    const n = new THREE.Vector3(moundHeight(x - e, z) - moundHeight(x + e, z), 2 * e, moundHeight(x, z - e) - moundHeight(x, z + e)).normalize();
    nor.push(n.x, n.y, n.z);
    if (i < rings && j < seg) { const a0 = i * (seg + 1) + j, b0 = a0 + seg + 1; idx.push(a0, a0 + 1, b0, b0, a0 + 1, b0 + 1); }
  }
  const mg = new THREE.BufferGeometry();
  mg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  mg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  mg.setIndex(idx);
  scene.add(new THREE.Mesh(mg, mat));

  // warning track follows the exact fence curve
  const tp = [], tc = [], ti = [], n = 96;
  const cin = new THREE.Color('#8a5b3c'), cout = new THREE.Color('#7a4f34');
  for (let i = 0; i <= n; i++) {
    const a = -Math.PI / 4 + (i / n) * (Math.PI / 2), f = fenceDistance(a);
    for (const [r, c] of [[f - 14, cin], [f + 1, cout]]) { tp.push(Math.sin(a) * r, 0.04, -Math.cos(a) * r); tc.push(c.r, c.g, c.b); }
    if (i < n) { const k = i * 2; ti.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3));
  tg.setAttribute('color', new THREE.Float32BufferAttribute(tc, 3));
  tg.setIndex(ti);
  scene.add(new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 })));

  const white = new THREE.MeshLambertMaterial({ color: '#d9dcda' });
  const base = new THREE.BoxGeometry(1.35, 0.28, 1.35);
  const im = new THREE.InstancedMesh(base, white, 4);
  const m = new THREE.Matrix4();
  const list = Array.isArray(bases) && bases.length >= 3 ? bases : [{ x: 63.6, z: -63.6 }, { x: 0, z: -127.3 }, { x: -63.6, z: -63.6 }];
  for (let i = 0; i < 3; i++) {
    const b = list[i], x = b.x ?? b[0], z = b.z ?? b[b.length - 1];
    m.makeRotationY(Math.PI / 4).setPosition(x * (i === 1 ? 1 : 0.99), 0.12, z);
    im.setMatrixAt(i, m);
  }
  m.makeScale(1.48, 0.5, 0.37).setPosition(0, MOUND_H + 0.02, -60.7);
  im.setMatrixAt(3, m);
  scene.add(im);
  return { setDetail(v) { mat.uniforms.uDetail.value = v; } };
}
