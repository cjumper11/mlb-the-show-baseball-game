/** Tiny DOM helpers. Text and class writes are skipped when nothing changed, so updating every frame is cheap. */
export function el(html, parent) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  const n = t.content.firstElementChild;
  if (parent) parent.appendChild(n);
  return n;
}
export const $ = (root, sel) => root.querySelector(sel);
export function text(n, v) { if (n._t !== v) { n._t = v; n.textContent = v; } }
export function cls(n, name, on) { const k = '_c' + name; on = !!on; if (n[k] !== on) { n[k] = on; n.classList.toggle(name, on); } }
export function show(n, on) { on = !!on; if (n._s !== on) { n._s = on; n.hidden = !on; } }
export function cssVar(n, k, v) { const q = '_v' + k; if (n[q] !== v) { n[q] = v; n.style.setProperty(k, v); } }
/** Horizontal position or scale as a transform, quantised so tiny changes do not restyle. */
export function slide(n, frac) { const v = Math.round(frac * 1000) / 10; if (n._x !== v) { n._x = v; n.style.transform = `translateX(${v}%)`; } }
export function scaleX(n, frac) { const v = Math.round(frac * 200) / 200; if (n._x !== v) { n._x = v; n.style.transform = `scaleX(${v})`; } }
/** A row of buttons acting as a radio group. Returns a setter. */
export function choice(root, onPick) {
  const bs = [...root.querySelectorAll('button')];
  const set = (v) => bs.forEach((b) => b.setAttribute('aria-checked', b.dataset.v === v));
  bs.forEach((b) => { b.setAttribute('role', 'radio'); b.addEventListener('click', () => { set(b.dataset.v); onPick(b.dataset.v); }); });
  root.setAttribute('role', 'radiogroup');
  return set;
}
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
