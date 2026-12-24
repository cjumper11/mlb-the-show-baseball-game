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

/** Four faint lobes, like a player under several light towers, plus a soft contact patch. */
export const playerShadow = () => canvasTexture(128, 128, (g) => {
  g.translate(64, 64);
  for (let i = 0; i < 4; i++) {
    g.save();
    g.rotate(Math.PI / 4 + (i * Math.PI) / 2);
    g.translate(26, 0); g.scale(1, 0.36);
    const r = g.createRadialGradient(-18, 0, 2, 0, 0, 36);
    r.addColorStop(0, 'rgba(0,0,0,.42)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(-40, -40, 80, 80);
    g.restore();
  }
  const r = g.createRadialGradient(0, 0, 0, 0, 0, 26);
  r.addColorStop(0, 'rgba(0,0,0,.75)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(-32, -32, 64, 64);
});

export const softDot = (color = '255,255,255') => canvasTexture(64, 64, (g) => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, `rgba(${color},1)`); r.addColorStop(0.35, `rgba(${color},.45)`); r.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
});

export const jerseyNumber = (number, fill, outline) => canvasTexture(128, 128, (g) => {
  g.font = `800 96px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = outline; g.fillStyle = fill;
  g.strokeText(String(number), 64, 68); g.fillText(String(number), 64, 68);
});

/** One spectator, tinted per instance. Red channel = clothing mask, green = skin mask. */
export const spectator = () => canvasTexture(64, 64, (g) => {
  g.fillStyle = '#0f0';
  g.beginPath(); g.arc(32, 17, 9, 0, 7); g.fill();
  g.fillStyle = '#f00';
  g.beginPath(); g.roundRect(15, 28, 34, 36, 12); g.fill();
  g.beginPath(); g.arc(32, 13, 9, Math.PI, 0); g.fill();
}, { data: true });

export const skyline = () => canvasTexture(2048, 256, (g, w, h) => {
  const rnd = scenery(77);
  g.clearRect(0, 0, w, h);
  for (let layer = 0; layer < 2; layer++) {
    let x = 0;
    while (x < w) {
      const bw = 26 + rnd() * 62;
      const mid = 1 - Math.abs(x / w - 0.62) * 1.5;
      const bh = 26 + rnd() * 70 + Math.max(0, mid) * 105 * rnd() * (layer ? 0.75 : 1);
      g.fillStyle = layer ? '#0b1220' : '#111b30';
      g.fillRect(x, h - bh, bw, bh);
      for (let y = h - bh + 6; y < h - 4; y += 8) {
        for (let k = x + 4; k < x + bw - 5; k += 7) {
          if (rnd() < 0.2) { g.fillStyle = `rgba(${rnd() < 0.7 ? '255,205,140' : '160,195,235'},${0.12 + rnd() * 0.3})`; g.fillRect(k, y, 3, 4); }
        }
      }
      x += bw + (rnd() < 0.3 ? 8 : 0);
    }
  }
});

export const lampPanel = () => canvasTexture(256, 128, (g, w, h) => {
  g.fillStyle = '#1a2130'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) {
    const cx = 16 + x * 32, cy = 16 + y * 32;
    const r = g.createRadialGradient(cx, cy, 1, cx, cy, 15);
    r.addColorStop(0, '#fff'); r.addColorStop(0.55, '#f2f6ff'); r.addColorStop(1, 'rgba(120,140,180,0)');
    g.fillStyle = r; g.fillRect(cx - 16, cy - 16, 32, 32);
  }
});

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
