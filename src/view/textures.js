import * as THREE from 'three';
import { FONT, scenery } from './util.js';

export function canvasTexture(w, h, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = opts.data ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.anisotropy = opts.anisotropy ?? 4;
  if (opts.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.userData.ctx = g;
  return t;
}

export const softDot = (color = '255,255,255') => canvasTexture(64, 64, (g) => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, `rgba(${color},1)`); r.addColorStop(0.35, `rgba(${color},.45)`); r.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
});

/** Distant city: three layers fading into the glow of the streets, with lit windows, crowns and beacons. */
export const skyline = () => canvasTexture(4096, 512, (g, w, h) => {
  const rnd = scenery(77);
  g.clearRect(0, 0, w, h);
  const glow = g.createLinearGradient(0, h * 0.35, 0, h); glow.addColorStop(0, 'rgba(60,74,110,0)'); glow.addColorStop(1, 'rgba(96,96,122,.42)'); g.fillStyle = glow; g.fillRect(0, 0, w, h);
  for (let layer = 0; layer < 3; layer++) {
    let x = -20;
    while (x < w) {
      const near = Math.min(...[0.17, 0.44, 0.7, 0.93].map((c) => Math.abs(x / w - c))), mid = Math.max(0, 1 - near * 13), bw = (20 + rnd() * 40) * (1 + layer * 0.3); // four clusters of towers
      const bh = 70 + rnd() * 80 + mid * 250 * rnd() ** 0.7 * [1, 0.8, 0.45][layer], top = h - bh, c = [[38, 48, 74], [25, 34, 55], [13, 20, 35]][layer], q = g.createLinearGradient(0, top, 0, h);
      q.addColorStop(0, `rgb(${c})`); q.addColorStop(1, `rgb(${c.map((v) => v + 26 - layer * 6)})`); g.fillStyle = q; g.fillRect(x, top, bw, bh);
      const crown = rnd(); // setbacks, spires, plant rooms
      if (crown < 0.3) { g.fillRect(x + bw * 0.2, top - 16, bw * 0.6, 20); g.fillRect(x + bw * 0.34, top - 28, bw * 0.32, 16); } else if (crown < 0.45) { g.beginPath(); g.moveTo(x, top + 1); g.lineTo(x + bw / 2, top - bw * 0.7); g.lineTo(x + bw, top + 1); g.fill(); } else if (crown < 0.6) g.fillRect(x + bw * 0.15, top - 7, bw * 0.3, 9);
      g.fillStyle = 'rgba(150,170,210,.10)'; g.fillRect(x, top, 1.5, bh); // edge catching the glow
      if (bh > 230) { const t = top - (crown < 0.3 ? 28 : 0); g.fillStyle = `rgb(${c})`; g.fillRect(x + bw / 2 - 1, t - 34, 2, 36); g.fillStyle = 'rgba(255,80,66,.9)'; g.fillRect(x + bw / 2 - 1.5, t - 36, 3, 3); }
      const warm = rnd() < 0.7, lit = 0.12 + rnd() * 0.3, sx = 5 + Math.floor(rnd() * 3), bands = rnd() < 0.3, k0 = [0.5, 0.75, 1][layer];
      for (let y = top + 6; y < h - 4; y += 6) { const all = bands && rnd() < 0.16; for (let k = x + 4; k < x + bw - 4; k += sx) if (all || rnd() < lit) { g.fillStyle = `rgba(${warm ? '255,208,150' : '184,212,242'},${(0.16 + rnd() * 0.55) * k0})`; g.fillRect(k, y, 2.4, 2.8); } }
      x += bw + (rnd() < 0.35 ? rnd() * 24 : 0);
    }
  }
});

export const lampPanel = () => canvasTexture(512, 256, (g, w, h) => {
  g.fillStyle = '#0c1018'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < 5; y++) for (let x = 0; x < 10; x++) {
    const cx = 26 + x * 51, cy = 26 + y * 51, r = g.createRadialGradient(cx, cy, 2, cx, cy, 23);
    r.addColorStop(0, '#fff'); r.addColorStop(0.62, '#fffdf6'); r.addColorStop(0.8, '#aab6c8'); r.addColorStop(1, '#20283a');
    g.fillStyle = r; g.beginPath(); g.arc(cx, cy, 23, 0, 7); g.fill();
  }
});

/** One padded wall panel, 8 ft wide: soft bulge, stitched seams, scuffs. */
export const wallPad = () => canvasTexture(512, 512, (g, w, h) => {
  const rnd = scenery(8), q = g.createLinearGradient(0, 0, w, 0);
  q.addColorStop(0, '#0a2a1d'); q.addColorStop(0.035, '#1c5138'); q.addColorStop(0.5, '#1e563c'); q.addColorStop(0.965, '#184830'); q.addColorStop(1, '#0a2a1d');
  g.fillStyle = q; g.fillRect(0, 0, w, h);
  const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, 'rgba(255,255,255,.10)'); v.addColorStop(0.06, 'rgba(255,255,255,0)'); v.addColorStop(0.75, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(20,10,4,.55)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(${rnd() < 0.5 ? '200,215,200' : '10,20,14'},${0.03 + rnd() * 0.09})`; g.lineWidth = 1 + rnd() * 5; const x = rnd() * w, y = h * (0.25 + rnd() * 0.75); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 90, y + (rnd() - 0.5) * 24); g.stroke(); }
}, { repeat: true, anisotropy: 8 });

/** Empty stadium seat on its concrete step, one seat wide and one row tall. */
export const seatRow = () => canvasTexture(128, 128, (g) => {
  g.fillStyle = '#6f7480'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#4a4e58'; g.fillRect(0, 92, 128, 36); g.fillStyle = '#8c919b'; g.fillRect(0, 88, 128, 4);
  g.fillStyle = '#10203f'; g.beginPath(); g.roundRect(10, 12, 108, 66, 12); g.fill();
  const q = g.createLinearGradient(0, 14, 0, 76); q.addColorStop(0, '#2f56a0'); q.addColorStop(0.3, '#234483'); q.addColorStop(1, '#16305f'); g.fillStyle = q; g.beginPath(); g.roundRect(14, 14, 100, 58, 10); g.fill();
  g.fillStyle = '#0b1730'; g.fillRect(12, 70, 104, 12); g.fillRect(2, 50, 8, 44); g.fillRect(118, 50, 8, 44);
}, { repeat: true, anisotropy: 8 });

export const wallMarker = (text) => canvasTexture(256, 128, (g) => {
  g.font = `800 104px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#f0d264'; g.fillText(text, 128, 70);
});

/** Pitch result marks carry a letter as well as a colour and shape. */
export function callMark(kind) {
  return canvasTexture(128, 128, (g) => {
    g.translate(64, 64); g.lineWidth = 9; g.lineJoin = 'round';
    const spec = { strike: ['#ff9b3d', 'S'], ball: ['#69b7ff', 'B'], foul: ['#ffe066', 'F'] }[kind];
    g.beginPath();
    if (kind === 'foul') { g.moveTo(0, -54); g.lineTo(54, 42); g.lineTo(-54, 42); g.closePath(); } else g.arc(0, 0, 48, 0, 7);
    g.fillStyle = kind === 'strike' ? spec[0] : 'rgba(8,13,24,.82)'; g.fill();
    g.strokeStyle = kind === 'strike' ? '#08101c' : spec[0]; g.stroke();
    g.fillStyle = kind === 'strike' ? '#08101c' : spec[0];
    g.font = `800 60px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(spec[1], 0, kind === 'foul' ? 18 : 5);
  });
}
