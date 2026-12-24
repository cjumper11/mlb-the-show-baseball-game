// Player surface: one physically based material whose colours, finish and cloth detail depend on the part of the body.
import * as THREE from 'three';
import { FONT, scenery } from './util.js';
import { canvasTexture } from './textures.js';

/** Tiling gradients of small folds (rg) and weave (ba), so bumps can be added in any projection without tangents. */
let weaveTex = null;
export function clothDetail() {
  if (weaveTex) return weaveTex;
  const n = 256, rnd = scenery(31), h = new Float32Array(n * n), w = new Float32Array(n * n), out = new Uint8Array(n * n * 4);
  const waves = Array.from({ length: 26 }, () => { const f = 1 + Math.floor(rnd() * 7), a = rnd() * 6.28; return [Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), rnd() * 6.28, 1 / (1 + f * 0.6)]; });
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let v = 0; for (const [a, b, p, k] of waves) v += Math.sin(((x * a + y * b) / n) * 6.2832 + p) * k;
    h[y * n + x] = 1 - Math.abs(Math.sin(v * 0.9)); // creases
    w[y * n + x] = Math.sin((x / n) * 6.2832 * 32) * Math.sin((y / n) * 6.2832 * 32) * 0.5 + (rnd() - 0.5) * 0.5;
  }
  const g = (f, x, y, dx, dy) => f[((y + dy + n) % n) * n + ((x + dx + n) % n)], q = (v) => Math.max(0, Math.min(255, 127.5 + v * 127.5));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4;
    out[i] = q((g(h, x, y, 1, 0) - g(h, x, y, -1, 0)) * 4); out[i + 1] = q((g(h, x, y, 0, 1) - g(h, x, y, 0, -1)) * 4);
    out[i + 2] = q((g(w, x, y, 1, 0) - g(w, x, y, -1, 0)) * 0.7); out[i + 3] = q((g(w, x, y, 0, 1) - g(w, x, y, 0, -1)) * 0.7);
  }
  weaveTex = new THREE.DataTexture(out, n, n, THREE.RGBAFormat);
  weaveTex.wrapS = weaveTex.wrapT = THREE.RepeatWrapping; weaveTex.generateMipmaps = true; weaveTex.minFilter = THREE.LinearMipmapLinearFilter; weaveTex.magFilter = THREE.LinearFilter; weaveTex.anisotropy = 4; weaveTex.needsUpdate = true;
  return weaveTex;
}

/** Sewn-on lettering. Upper half: chest word. Lower half: cap letter (left) and number (right). r = face, g = outline. */
const letters = new Map();
export function lettering(word, number) {
  const key = `${word}|${number}`;
  if (letters.has(key)) return letters.get(key);
  const t = canvasTexture(512, 512, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const put = (s, x, y, size, font, max) => {
      g.font = font.replace('%', size); const k = Math.min(1, max / g.measureText(s).width);
      g.save(); g.translate(x, y); g.scale(k, 1);
      g.lineWidth = size * 0.16; g.strokeStyle = '#0f0'; g.strokeText(s, 0, 0); g.fillStyle = '#f00'; g.fillText(s, 0, 0); g.restore();
    };
    g.save(); g.translate(256, 128); g.rotate(-0.09); put(word, 0, 0, 150, 'italic 700 %px Georgia,"Times New Roman",serif', 440);
    g.fillStyle = '#f00'; g.beginPath(); g.moveTo(-200, 78); g.quadraticCurveTo(0, 60, 215, 66); g.quadraticCurveTo(0, 74, -200, 92); g.fill(); g.restore(); // script tail
    put(word[0] ?? '', 128, 388, 210, '800 %px Georgia,serif', 200);
    if (number !== '') put(String(number), 384, 390, 250, `800 %px ${FONT}`, 215);
  }, { data: true, anisotropy: 8 });
  letters.set(key, t);
  return t;
}
export function disposeLettering() { for (const t of letters.values()) t.dispose(); letters.clear(); }

const KINDS = 20;
//             skin jers pant belt shoe sole undr cap  bill lthr lace wood grip hand hair eye  gear metl cuff bckl
const ROUGH = [.52, .86, .84, .38, .42, .6, .62, .8, .78, .58, .6, .34, .85, .6, .8, .08, .45, .35, .85, .25];
const SHELL = 0.16; // helmets are lacquered

const declare = `
varying vec3 vB; varying vec3 vBN; varying vec2 vI;
uniform vec3 uCol[${KINDS}]; uniform float uRough[${KINDS}]; uniform vec3 uTrim, uTrim2, uWordC, uWordO, uNumC, uNumO; uniform sampler2D uCloth, uWord;
uniform float uFade, uHelmet, uPiping, uSeed, uDirt, uFine, uBeard, uSock;
float bayer2(vec2 a){ a=floor(a); return fract(a.x/2.+a.y*a.y*.75); }
float bayer4(vec2 a){ return bayer2(.5*a)*.25+bayer2(a); }
float n31(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); vec4 h=vec4(0.,57.,113.,170.)+dot(i,vec3(1.,57.,113.));
  vec4 a=fract(sin(h)*43758.5453), b=fract(sin(h+1.)*43758.5453); vec4 m=mix(a,b,f.x); return mix(mix(m.x,m.y,f.y),mix(m.z,m.w,f.y),f.z); }
float band(float v, float c, float w){ float e=fwidth(v)+1e-4; return smoothstep(w+e,w-e,abs(v-c)); }
vec2 ink(vec2 uv){ vec4 t=texture2D(uWord,uv); float o=smoothstep(.3,.7,max(t.r,t.g)), f=smoothstep(.35,.65,t.r); return vec2(f,o)*step(0.,uv.x)*step(uv.x,1.); }`;

const shade = `
int kind=int(vI.x+.5); vec3 p=vB; vec3 bn=normalize(vBN); vec3 c=uCol[kind]; float ro=uRough[kind], me=0., cloth=0., micro=0.; vec3 h=p-vec3(0.,5.74,-.1);
float ax=abs(p.x), arm=(ax-.68)*.766-(p.y-4.9)*.6428, near=uFine;
if(kind==1){ cloth=1.;
  if(ax<.7){
    float front=step(p.z,0.);
    vec2 w=front>.5?ink(vec2(.5-p.x/1.02,.5+clamp((p.y-4.07)/.56,0.,1.)*.5)):vec2(0.);
    vec2 u=front<.5?ink(vec2(.75+p.x/1.0,clamp((p.y-3.86)/.92,0.,1.)*.5))*step(ax,.24):vec2(0.);
    float placket=front*band(ax,.052,.004)*step(p.y,4.98); c*=1.-.35*placket*near;
    float bt=front*(1.-smoothstep(.017,.024,length(vec2(p.x,fract((p.y-3.42)/.31)*.31-.155)))); c=mix(c,vec3(.82),bt*near*.8);
    c=mix(c,uTrim,front*uPiping*band(ax,.078,.012));
    c=mix(c,uWordO,w.y); c=mix(c,uWordC,w.x); c=mix(c,uNumO,u.y); c=mix(c,uNumC,u.x); ro=mix(ro,.62,max(w.y,u.y));
    c*=1.-.22*near*band(ax,.56,.004)*step(p.y,4.35);
  } else { c=mix(c,uTrim,smoothstep(.76,.768,arm)); c=mix(c,uTrim2,band(arm,.76,.009)*uPiping); c*=1.-.25*near*band(arm,.742,.004); c*=1.-.6*smoothstep(.818,.838,arm); }
}
else if(kind==2){ cloth=1.; float t=3.06-p.y, cx=.3+t*.105; float side=step(0.,(ax-cx))*step(.35,abs(bn.x));
  c=mix(c,uTrim,side*band(p.z,.0,.034)*step(.02,t)); c*=1.-.2*near*side*band(p.z,.05,.004);
  float pk=step(0.,p.z)*step(.12,ax)*step(ax,.42); c*=1.-.3*near*pk*band(p.y,2.98,.005);
  float sk=uSock*smoothstep(1.86,1.875,t); c=mix(c,uCol[7],sk); c*=1.-.35*uSock*band(t,1.862,.012); c*=1.-.16*sk*near*step(.5,fract(ax*46.));
  float d=n31(p*vec3(5.,3.,5.)+uSeed*40.), z=smoothstep(.9,1.5,t)*smoothstep(2.4,1.6,t)*step(p.z,.02)+.55*smoothstep(2.3,2.9,t)+.5*smoothstep(.6,.1,t)*step(.05,p.z);
  c=mix(c,vec3(.24,.135,.075),uDirt*z*smoothstep(.38,.78,d)); }
else if(kind==3){ float lp=band(ax,.2,.03)+band(ax,.42,.03); c=mix(c,uCol[2]*.92,clamp(lp,0.,1.)); ro=mix(ro,.8,clamp(lp,0.,1.)); }
else if(kind==0||kind==6||kind==13){ micro=1.; float pore=n31(p*70.); c*=.94+.12*mix(.5,pore,near);
  if(kind==0){
    float my=h.y+.21-h.x*h.x*1.6, m=length(vec2(h.x,my*(my>0.?3.4:2.5))); float lips=smoothstep(.062,.044,m)*step(h.z,-.23); c=mix(c,c*vec3(.84,.64,.62),lips*.75);
    c*=1.-.62*near*smoothstep(.0065,.002,abs(my))*smoothstep(.066,.05,abs(h.x))*step(h.z,-.2);
    c*=1.-.55*near*smoothstep(.02,.009,length(vec2(abs(h.x)-.027,(h.z+.35)*.7)))*step(bn.y,-.25)*step(-.17,h.y);
    float brow=smoothstep(.02,.011,abs(h.y-.052-.02*sin((abs(h.x)-.04)*16.)))*smoothstep(.035,.05,abs(h.x))*smoothstep(.175,.155,abs(h.x))*step(h.z,-.18);
    c=mix(c,uCol[14]*1.3,brow*(.5+.4*n31(p*vec3(160.,60.,60.))));
    float jaw=smoothstep(-.09,-.19,h.y+.12*smoothstep(-.1,.05,h.z))*smoothstep(-.44,-.36,h.y)*step(h.z,.06); jaw=max(jaw*(1.-smoothstep(.09,.07,m)*.8),band(h.y,-.166,.012)*step(abs(h.x),.07)*step(h.z,-.25)*.6);
    c=mix(c,uCol[14]*1.1,jaw*uBeard*(.6+.4*n31(p*110.))); c*=mix(vec3(1.),vec3(1.05,.9,.88),smoothstep(.09,.03,length(vec2(abs(h.x)-.16,h.y+.08)))*.32);
    c*=1.-.12*smoothstep(.05,.02,length(vec2((abs(h.x)-.104)*.7,h.y+.052))); // under the eyes
  } else if(kind==6){ float slv=smoothstep(.02,.08,distance(uCol[6],uCol[0])); // a knitted undershirt, or a bare arm
    c*=mix(.52,1.,smoothstep(.83,1.02,arm)); // shaded by the cuff above it
    if(slv>.5){ cloth=.75; micro=0.; ro=.8; float cr=n31(vec3(arm*13.+p.z*5.,p.y*2.2,p.z*3.)); c*=.86+.24*cr; c*=1.-.3*near*band(arm,1.86,.006); c*=.96+.08*step(.5,fract(arm*60.)); } }
  if(kind==13&&uCol[13].b>.5*uCol[13].r+.35){ micro=0.; cloth=.6; ro=.55; }
}
else if(kind==7){ if(uHelmet>.5){ ro=${SHELL}; } else { cloth=.7; float a=atan(h.x,h.z-.03); c*=1.-.28*near*(1.-smoothstep(.0,.03,abs(fract(a/1.0472)-.5)*.6)); }
  vec2 w=h.z<0.?ink(vec2(.25-h.x/.62,clamp((h.y-.115)/.24,0.,1.)*.5))*step(abs(h.x),.14)*step(.115,h.y):vec2(0.); c=mix(c,uWordO,w.y); c=mix(c,uTrim2,w.x); }
else if(kind==8){ if(uHelmet>.5) ro=${SHELL}; else { cloth=.6; c*=1.-.18*near*step(.0,bn.y)*band(fract(h.z*22.),.5,.09); } if(bn.y<0.) c*=.45; }
else if(kind==9){ micro=1.6; float g=n31(p*26.); c*=.72+.5*g; ro+=.12*(g-.5); }
else if(kind==11){ float g=n31(vec3(p.x*40.,p.y*1.6,p.z*40.)), r=n31(vec3(p.x*110.,p.y*5.,p.z*110.)); c*=.74+.36*g+.18*r; float lb=band(p.y,1.52,.085)*step(p.z,.0); c=mix(c,c*.35,lb*band(length(vec2(p.x*1.4,p.y-1.52)),.075,.008)); c=mix(c,c*.4,band(p.y,1.3,.006)+band(p.y,1.75,.006)); }
else if(kind==12){ float s=fract(p.y*13.+atan(p.x,p.z)*.159); c*=.55+.6*smoothstep(.0,.25,s); }
else if(kind==14){ c*=.6+.8*n31(p*vec3(90.,24.,90.)); }
else if(kind==15){ vec2 e=vec2(abs(h.x)-.104,h.y+.016); float r=length(e); float w=1.-e.x*e.x*340., hi=.0135*w-.001, lo=-.0165*w; vec3 iris=mix(vec3(.17,.10,.055),vec3(.10,.13,.15),step(.72,fract(uSeed*7.3)));
  c=mix(vec3(.74,.70,.67),iris*(.75+.5*smoothstep(.008,.018,r)),smoothstep(.0215,.019,r)); c=mix(c,iris*.35,band(r,.0195,.0014)); c=mix(c,vec3(.01),smoothstep(.0098,.0082,r)); c*=mix(.5,1.,smoothstep(hi,hi-.011,e.y));
  c=mix(c,vec3(1.),.85*smoothstep(.0052,.0034,length(e-vec2(-.007,.0065)))); // a floodlight in the eye
  float lid=max(smoothstep(hi-.001,hi+.0015,e.y),smoothstep(lo+.001,lo-.0015,e.y)); c=mix(c,uCol[0]*vec3(.84,.74,.70),lid); c*=1.-.72*smoothstep(.0035,.0012,abs(e.y-hi)); ro=mix(ro,.5,lid); }
else if(kind==4){ float ty=p.y+.243; float l=step(ax,.67)*step(.57,ax)*step(-.33,p.z)*step(p.z,-.06)*step(.15,ty); c=mix(c,uTrim2,l*smoothstep(.55,.7,abs(fract(p.z*17.)-.5)*2.)); c=mix(c,uTrim2,band(p.z+ty*.6,.12,.02)*step(.05,ty)*step(ty,.2)); }
else if(kind==16){ float q=band(fract(p.y*4.2),.5,.035); c*=1.-.45*q; c=mix(c,uTrim,band(ax,.36,.012)*step(3.4,p.y)*step(p.y,4.9)); }
else if(kind==17){ me=.6; } else if(kind==19){ me=.9; }
float ao=vI.y/255.;
diffuseColor.rgb=c;`;

/** uniforms: per-player values; the program is shared by everyone. */
export function playerMaterial() {
  const u = {
    uCol: { value: Array.from({ length: KINDS }, () => new THREE.Color()) }, uRough: { value: ROUGH }, uCloth: { value: clothDetail() }, uWord: { value: null },
    uFade: { value: 1 }, uHelmet: { value: 0 }, uPiping: { value: 1 }, uSeed: { value: 0 }, uDirt: { value: 0.4 }, uFine: { value: 1 }, uBeard: { value: 0 }, uSock: { value: 0 }, uGirth: { value: new THREE.Vector2() },
  };
  for (const k of ['uTrim', 'uTrim2', 'uWordC', 'uWordO', 'uNumC', 'uNumO']) u[k] = { value: new THREE.Color() };
  const m = new THREE.MeshStandardMaterial({ roughness: 1 });
  m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aInfo; varying vec3 vB; varying vec3 vBN; varying vec2 vI; uniform vec2 uGirth; uniform float uSock;')
      .replace('#include <begin_vertex>', `vB=position; vBN=normal; vI=aInfo; vec3 transformed=position;
        if(aInfo.x>.5&&aInfo.x<3.5||aInfo.x>5.5&&aInfo.x<6.5||aInfo.x>18.5){ float b=smoothstep(4.7,3.7,position.y)*smoothstep(2.7,3.3,position.y)*step(abs(position.x),.72)*(position.z<0.?1.:.35); transformed+=normal*(uGirth.x+uGirth.y*b); }
        if(uSock>.5&&aInfo.x>1.5&&aInfo.x<2.5) transformed-=normal*.05*smoothstep(1.26,1.12,position.y);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + declare)
      .replace('#include <color_fragment>', `if(uFade<.99 && bayer4(gl_FragCoord.xy)>=uFade) discard;\n${shade}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(ro,.05,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=me;')
      .replace('#include <normal_fragment_maps>', `
        if(near>.02 && (cloth>.01||micro>.01)){
          vec3 an=abs(bn), dx=dFdx(vB), dy=dFdy(vB); vec3 g; vec2 a,ax2,ay2;
          int k=an.x>an.y&&an.x>an.z?0:an.y>an.z?1:2;
          if(k==0){a=vB.zy;ax2=dx.zy;ay2=dy.zy;} else if(k==1){a=vB.xz;ax2=dx.xz;ay2=dy.xz;} else {a=vB.xy;ax2=dx.xy;ay2=dy.xy;}
          vec2 f=textureGrad(uCloth,a*.62+uSeed,ax2*.62,ay2*.62).rg-.498, w=textureGrad(uCloth,a*7.,ax2*7.,ay2*7.).ba-.498;
          vec2 q=cloth*(f*.34+w*.5)+micro*(w*.22);
          g=k==0?vec3(0.,q.y,q.x):k==1?vec3(q.x,0.,q.y):vec3(q,0.);
          vec3 sx=dFdx(vViewPosition), sy=dFdy(vViewPosition), r1=cross(sy,normal), r2=cross(normal,sx); float det=dot(sx,r1);
          vec3 sg=sign(det)*(dot(g,dx)*r1+dot(g,dy)*r2);
          normal=normalize(abs(det)*normal+sg*near);
        }`)
      .replace('#include <aomap_fragment>', `
        reflectedLight.indirectDiffuse*=ao; reflectedLight.indirectSpecular*=ao*ao; reflectedLight.directDiffuse*=mix(1.,ao,.45); reflectedLight.directSpecular*=ao;
        { float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.); reflectedLight.directDiffuse+=diffuseColor.rgb*fr*.16*cloth*ao;
          if(kind==0||kind==6&&cloth<.1) reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(.10,.03,.015)*ao; }`);
  };
  m.customProgramCacheKey = () => 'player';
  return m;
}
