// Playing surface: turf, clay and chalk computed in the material, so edges stay crisp at any distance and take real light and shadow.
import * as THREE from 'three';
import { scenery } from './util.js';

const MOUND_H = 0.83, MOUND_Z = -59, MOUND_R = 9;
export function moundHeight(x, z) {
  const d = Math.hypot(x, z - MOUND_Z);
  if (d >= MOUND_R) return 0;
  const t = Math.min(1, Math.max(0, (MOUND_R - d) / (MOUND_R - 2.4)));
  return MOUND_H * t * t * (3 - 2 * t);
}

/** Tiling height drawings turned into slope (rg), height (b) and a second tone (a). */
function relief(n, draw, slope) {
  const c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, n, n); draw(g, n);
  const s = g.getImageData(0, 0, n, n).data, out = new Uint8Array(n * n * 4), q = (v) => Math.max(0, Math.min(255, 127.5 + v));
  const H = (x, y) => s[(((y + n) % n) * n + ((x + n) % n)) * 4];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4;
    out[i] = q((H(x + 1, y) - H(x - 1, y)) * slope); out[i + 1] = q((H(x, y + 1) - H(x, y - 1)) * slope); out[i + 2] = s[i]; out[i + 3] = s[i + 1];
  }
  const t = new THREE.DataTexture(out, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
/** Smooth random blotches, 64 cells across, 4 texels each: far cheaper on a phone than computing them for every pixel. */
function blotches() {
  const C = 64, K = 4, n = C * K, rnd = scenery(77), v = Float32Array.from({ length: C * C }, rnd), out = new Uint8Array(n * n), f = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = Math.floor(x / K), j = Math.floor(y / K), u = f((x % K) / K), w = f((y % K) / K), i1 = (i + 1) % C, j1 = (j + 1) % C;
    out[y * n + x] = 255 * ((v[j * C + i] * (1 - u) + v[j * C + i1] * u) * (1 - w) + (v[j1 * C + i] * (1 - u) + v[j1 * C + i1] * u) * w);
  }
  const t = new THREE.DataTexture(out, n, n, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
const wrap = (n, x, y, r, f) => { for (const ox of [0, -n, n]) for (const oy of [0, -n, n]) if (x + ox > -r && x + ox < n + r && y + oy > -r && y + oy < n + r) f(x + ox, y + oy); };
const blades = (g, n) => {
  const rnd = scenery(12); g.lineCap = 'round';
  for (let i = 0; i < 6500; i++) { // later blades lie on top and are brighter; green holds a per-blade tone
    const x = rnd() * n, y = rnd() * n, a = -Math.PI / 2 + (rnd() - 0.5) * 2.1, l = 14 + rnd() * 22, v = 40 + (i / 6500) * 185 + rnd() * 30, tone = rnd() * 255, w = 1.2 + rnd() * 1.6;
    g.strokeStyle = `rgb(${v | 0},${tone | 0},0)`; g.lineWidth = w;
    wrap(n, x, y, 40, (X, Y) => { g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + Math.cos(a) * l * 0.5, Y + Math.sin(a) * l * 0.6, X + Math.cos(a + 0.4) * l, Y + Math.sin(a + 0.4) * l); g.stroke(); });
  }
};
const grains = (g, n) => {
  const rnd = scenery(5); g.fillStyle = 'rgb(110,120,0)'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 420; i++) { const r = 14 + rnd() * 46, v = rnd() < 0.5 ? 60 : 165, x = rnd() * n, y = rnd() * n; wrap(n, x, y, r, (X, Y) => { const q = g.createRadialGradient(X, Y, 0, X, Y, r); q.addColorStop(0, `rgba(${v},${v},0,.22)`); q.addColorStop(1, `rgba(${v},${v},0,0)`); g.fillStyle = q; g.fillRect(X - r, Y - r, 2 * r, 2 * r); }); }
  for (let i = 0; i < 15000; i++) { const r = 0.6 + rnd() ** 5 * 4.2, v = 70 + rnd() * 170, x = rnd() * n, y = rnd() * n, t = rnd() * 255; g.fillStyle = `rgba(${v | 0},${t | 0},0,.8)`; wrap(n, x, y, r, (X, Y) => { g.beginPath(); g.ellipse(X, Y, r, r * (0.6 + rnd() * 0.4), rnd() * 3, 0, 7); g.fill(); }); }
};

const head = `
varying vec2 vP; varying vec3 vWN;
uniform vec3 uGrass, uDirt, uChalk; uniform sampler2D uBlade, uGrain, uNoise; uniform float uDetail;
float noise(vec2 p){ return texture2D(uNoise,p*.015625).r; } // 64 cells to a tile
float box(vec2 p, vec2 h){ vec2 d=abs(p)-h; return max(d.x,d.y); }
float fill(float d){ return clamp(.5-d/max(fwidth(d),1e-4),0.,1.); }
// share of a pixel covered by a line of half-width h. The width of a pixel comes from the plain coordinate: abs() has no slope at the middle of the line, which is what makes thin lines break into teeth
float line(float v, float h, float w){ w=max(w*1.25,1e-4); return clamp((v+h)/w+.5,0.,1.)-clamp((v-h)/w+.5,0.,1.); }
float stripe(float v){ float w=fwidth(v)*1.2+.012; float t=abs(fract(v)-.5)*2.; return smoothstep(.5-w,.5+w,t)*2.-1.; }`;

const body = `
vec2 p=vP; vec2 q=vec2(p.x-p.y,-p.x-p.y)*.70710678; // q.x runs to first base, q.y to third
float far=length(fwidth(p)), near=uDetail*clamp(1.15-far*2.2,0.,1.);
float n1=noise(p*.045), n2=noise(p*.21), n3=noise(p*1.1), big=n1*.55+n2*.3+n3*.15;
vec2 slope=vec2(0.); vec3 eye=normalize(cameraPosition-vec3(p.x,0.,p.y));

// --- turf. Mown bands show because blades lean away from or towards the viewer
float outf=step(95.,length(p-vec2(0.,-60.5)));
vec2 lay1=outf>.5?vec2(.7071,-.7071):vec2(0.,1.), lay2=vec2(.7071,.7071);
float s1=outf>.5?stripe(q.y/36.):stripe(p.x/15.), s2=outf>.5?stripe(q.x/36.):0.;
float lean=s1*dot(eye.xz,lay1)+s2*dot(eye.xz,lay2)*.8;
vec4 bl=texture2D(uBlade,p*.16), bl2=texture2D(uBlade,p.yx*.047+.37);
vec3 grass=uGrass*(1.+.21*lean)*(.80+.40*big);
grass=mix(grass,grass*vec3(1.28,1.08,.72),smoothstep(.56,.8,n2*.6+n3*.4)*.45);              // dry patches
float worn=smoothstep(16.,4.,abs(length(p-vec2(0.,-59.))-13.))*.0+smoothstep(6.,1.,length(p-vec2(0.,-24.)))*.35;
grass*=1.+uDetail*(bl2.b-.5)*.30;
grass*=1.+near*((bl.b-.42)*1.25); grass=mix(grass,grass*vec3(1.22,1.07,.66),near*smoothstep(.62,.95,bl.a)*.6);
grass=mix(grass,uDirt*.8,worn*smoothstep(.45,.75,n3));

// --- clay: watered and dragged, scuffed where people stand
vec4 gr=texture2D(uGrain,p*.21), gr2=texture2D(uGrain,p.yx*.034+.2);
float home=length(p), hill=length(p-vec2(0.,-59.));
float ring=home<16.?home:hill<11.?hill:length(p-vec2(0.,-60.5));
float rake=sin(ring*22.+noise(p*.9)*5.)*.5+.5;
vec2 bb=vec2(abs(p.x)-3.2,p.y);
float feet=smoothstep(2.6,.4,length((bb-vec2(.1,.1))*vec2(1.,.72)))+smoothstep(2.4,.3,length(p-vec2(0.,-60.)))+smoothstep(2.2,.2,length(p-vec2(-.4,-55.4)))+smoothstep(2.,.4,length(p-vec2(0.,5.)));
feet=clamp(feet,0.,1.);
float gouge=smoothstep(.50,.66,noise(p*vec2(3.1,2.3)+7.))*feet, wet=smoothstep(.40,.72,n1*.35+n2*.4+n3*.25)*(1.-feet*.7);
vec3 dirt=uDirt*(.86+.26*big)*mix(vec3(1.),vec3(.72,.68,.66),wet*.75);
dirt*=1.+uDetail*(gr2.b-.45)*.55; dirt*=1.+near*((gr.b-.44)*.95); dirt=mix(dirt,dirt*vec3(1.2,1.12,1.02),near*smoothstep(.7,.95,gr.a)*.5);
dirt*=1.-near*.10*rake*(1.-feet); dirt*=1.-gouge*.20*uDetail; dirt=mix(dirt,uDirt*1.18,feet*.28*(1.-gouge));

float ragged=uDetail*(.16*(noise(p*2.6)-.5)+.10*(noise(p*9.)-.5));
float arc=length(p-vec2(0.,-60.5))-95.;
float skin=max(arc,max(-q.x-3.2,-q.y-3.2));
float d1=box(q-vec2(45.,45.),vec2(41.8));
vec2 b1=vec2(63.6,-63.6), b2=vec2(0.,-127.3);
float cut=min(length(vec2(abs(p.x),p.y)-b1),length(p-b2))-13.;
float inGrass=max(d1,-cut);
float dirtD=max(skin,-inGrass);
dirtD=min(dirtD,home-13.); dirtD=min(dirtD,hill-9.); dirtD=min(dirtD,length(vec2(abs(p.x)-37.,p.y-8.))-5.);
dirtD+=ragged;
float dm=fill(dirtD);
vec3 c=mix(grass,dirt,dm);
c*=1.-.42*smoothstep(.34,0.,dirtD+.02)*smoothstep(-.42,-.02,dirtD)*dm;                  // turf stands proud of the clay
c=mix(c,c*vec3(1.16,.98,.78),smoothstep(1.6,0.,dirtD)*(1.-dm)*.6);                      // clay kicked into the edge
slope+=(1.-dm)*near*(bl.rg-.498)*1.9;
slope+=dm*(near*(gr.rg-.498)*1.15+uDetail*(gr2.rg-.498)*.34);
slope+=dm*near*normalize(p-vec2(0.,ring==home?0.:-59.)+1e-3)*cos(ring*22.+noise(p*.9)*5.)*.085*(1.-feet);
slope+=dm*uDetail*gouge*(vec2(noise(p*5.),noise(p*5.+9.))-.5)*.8;

// --- chalk: laid by hand, thinned where it has been walked on
float wq=fwidth(q.x), wr=fwidth(q.y), wx=fwidth(p.x), wz=fwidth(p.y);
float chalk=0., wob=uDetail*clamp(1.2-far*9.,0.,1.)*(.055*(noise(p*1.7)-.5)+.018*(noise(p*9.)-.5)); // the wavering edge is only for close up
chalk=max(chalk,line(q.y,.17-wob,wr)*step(3.6,q.x)*step(q.x,329.));
chalk=max(chalk,line(q.x,.17-wob,wq)*step(3.6,q.y)*step(q.y,329.));
float bx=abs(bb.x), bz=abs(bb.y);
chalk=max(chalk,line(bx-2.,.15-wob,wx)*(1.-clamp((bz-3.15)/wz+.5,0.,1.)));
chalk=max(chalk,line(bz-3.,.15-wob,wz)*(1.-clamp((bx-2.15)/wx+.5,0.,1.)));
vec2 cb=vec2(abs(p.x)-1.8,p.y-5.5);
chalk=max(chalk,line(cb.x,.12-wob,wx)*(1.-clamp((abs(cb.y)-2.4)/wz+.5,0.,1.))*.85);
chalk=max(chalk,line(q.y+3.,.13-wob,wr)*step(45.,q.x)*step(q.x,90.));
float dust=smoothstep(.4,.0,abs(box(bb,vec2(2.,3.))))*.10*dm*uDetail;
float gone=smoothstep(.36,.70,noise(p*4.3+3.)*.6+gr.b*.4*uDetail+.12*(1.-uDetail))*(.20+.75*feet*smoothstep(3.4,2.,abs(p.y)));
chalk*=1.-gone*mix(.55,1.,uDetail); chalk=max(chalk,dust*n3*2.);
c=mix(c,uChalk*(.88+.16*gr.b),chalk); slope*=1.-chalk*.6;

// --- home plate, with a dark set edge and dirt tracked over it
float pl=max(box(p-vec2(0.,-.02),vec2(.71,.70)),dot(vec2(abs(p.x),p.y),vec2(.7071))-.5);
float plate=fill(pl), smudge=smoothstep(.45,.78,noise(p*3.7+2.)*.65+n3*.35);
c=mix(c,uDirt*.22,fill(pl-.075)*.9); c=mix(c,mix(uChalk*1.02,uDirt*1.1,smudge*.42*uDetail),plate); slope*=1.-plate*.9;

float ro=mix(mix(.86,.95,big),mix(.97,.80,wet),dm); ro=mix(ro,.95,chalk); ro=mix(ro,.5,plate);
vec3 wn=normalize(vWN+vec3(-slope.x,0.,-slope.y));
float cavity=mix(1.,mix(.62+.5*bl.b,.76+.4*gr.b,dm),near);
diffuseColor.rgb=c;`;

function surface(uniforms) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP; varying vec3 vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=(modelMatrix*vec4(position,1.)).xz; vWN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + head).replace('#include <color_fragment>', body)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=ro;').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(wn,0.)).xyz);')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=cavity; reflectedLight.directSpecular*=mix(.35,1.,plate); reflectedLight.indirectSpecular*=mix(.3,1.,plate);');
  };
  m.customProgramCacheKey = () => 'field';
  return m;
}

export function createField(scene, fenceDistance, bases) {
  const blade = relief(512, blades, 0.5), grain = relief(512, grains, 0.5);
  const uniforms = { uGrass: { value: new THREE.Color('#3f5c2b') }, uDirt: { value: new THREE.Color('#80513a') }, uChalk: { value: new THREE.Color('#dcdcd6') }, uBlade: { value: blade }, uGrain: { value: grain }, uNoise: { value: blotches() }, uDetail: { value: 1 } };
  const mat = surface(uniforms), shadowed = (m) => { m.receiveShadow = true; scene.add(m); return m; };
  shadowed(new THREE.Mesh(new THREE.PlaneGeometry(900, 760).rotateX(-Math.PI / 2).translate(0, 0, -260), mat));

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
  mg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); mg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); mg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  mg.setIndex(idx);
  shadowed(new THREE.Mesh(mg, mat));

  // warning track follows the exact fence curve
  const tp = [], tn = [], tu = [], ti = [], n = 96;
  for (let i = 0; i <= n; i++) {
    const a = -Math.PI / 4 + (i / n) * (Math.PI / 2), f = fenceDistance(a);
    for (const r of [f - 14, f + 1]) { const x = Math.sin(a) * r, z = -Math.cos(a) * r; tp.push(x, 0.04, z); tn.push(0, 1, 0); tu.push(x * 0.05, z * 0.05); }
    if (i < n) { const k = i * 2; ti.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); tg.setAttribute('normal', new THREE.Float32BufferAttribute(tn, 3)); tg.setAttribute('uv', new THREE.Float32BufferAttribute(tu, 2)); tg.setIndex(ti);
  const track = new THREE.MeshStandardMaterial({ color: '#74482f', roughness: 0.95, envMapIntensity: 0.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
  shadowed(new THREE.Mesh(tg, track));

  // bases: canvas bags with rounded shoulders, and the rubber
  const bag = new THREE.BoxGeometry(1.3, 0.26, 1.3, 6, 3, 6), bp = bag.attributes.position;
  for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i), e = Math.max(Math.abs(x), Math.abs(z)) / 0.65; if (y > 0) bp.setY(i, y * (1.12 - 0.42 * e ** 6)); const k = 1 - 0.035 * (Math.abs(x * z) / 0.42) ** 3 - (y > 0 ? 0.03 : 0); bp.setX(i, x * k); bp.setZ(i, z * k); }
  bag.computeVertexNormals();
  const white = new THREE.MeshStandardMaterial({ color: '#d3d3cc', roughness: 0.62 }), im = new THREE.InstancedMesh(bag, white, 3), m = new THREE.Matrix4();
  const list = Array.isArray(bases) && bases.length >= 3 ? bases : [{ x: 63.6, z: -63.6 }, { x: 0, z: -127.3 }, { x: -63.6, z: -63.6 }];
  for (let i = 0; i < 3; i++) { const b = list[i], x = b.x ?? b[0], z = b.z ?? b[b.length - 1]; m.makeRotationY(Math.PI / 4).setPosition(x * (i === 1 ? 1 : 0.99), 0.12, z); im.setMatrixAt(i, m); }
  im.castShadow = im.receiveShadow = true; scene.add(im);
  const rubber = shadowed(new THREE.Mesh(new THREE.BoxGeometry(2, 0.12, 0.5), white)); rubber.position.set(0, MOUND_H + 0.0, -60.7);
  return { setDetail(v) { uniforms.uDetail.value = v; } };
}
