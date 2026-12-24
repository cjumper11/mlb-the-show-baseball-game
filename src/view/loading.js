// Shown while the park is being built, a slice per frame, so the first thing on screen is alive rather than frozen.
import { $, cls, el, scaleX, text } from './dom.js';

export const LOADING_CSS = `
.nd-load{position:absolute;inset:0;pointer-events:none;transition:opacity .45s;background:
 radial-gradient(60% 22% at 50% 63%,rgba(190,208,236,.20),transparent 70%),
 linear-gradient(180deg,#050912 0,#0b1424 38%,#16233a 58%,#1c2b22 62%,#22351f 74%,#172612 100%)}
.nd-load.off{opacity:0}
.nd-load div{position:absolute;right:2.2em;bottom:2em;width:15em;font-weight:700;color:#d5deeb;text-shadow:0 1px 3px #000}
.nd-load .nd-bar{margin-top:.5em}.nd-load .nd-bar s{background:var(--gold)}
.nd-load.solo div{right:auto;left:50%;bottom:44%;transform:translateX(-50%);text-align:center}
.nd.tall .nd-load:not(.solo) div{right:18px;left:18px;width:auto;bottom:auto;top:calc(18px + env(safe-area-inset-top,0px))}
@media (prefers-reduced-motion:reduce){.nd-load{transition:none}}
`;

/** build is a generator that yields the share done, 0 to 1; a negative share means wait for the next frame. */
export function createLoading(root, build, onDone) {
  const box = el('<div class="nd-load" role="status"><div><span>Getting the park ready</span><span class="nd-bar"><s></s></span></div></div>', root), bar = $(box, 's');
  root.prepend(box);
  let frames = 0, run = null, done = false;
  return {
    get done() { return done; },
    /** The player has already pressed play, so the message takes the middle of the screen. */
    solo(on) { cls(box, 'solo', on); if (on) text($(box, 'span'), 'Opening the gates'); },
    /** One frame's worth of work. */
    step() {
      if (done || ++frames < 3) return; // let the title appear first
      run ??= build();
      const t = performance.now();
      do {
        const r = run.next();
        if (r.done) { done = true; onDone(); cls(box, 'off', true); setTimeout(() => box.remove(), 600); return; }
        scaleX(bar, Math.abs(r.value));
        if (r.value < 0) return;
      } while (performance.now() - t < 14);
    },
  };
}
