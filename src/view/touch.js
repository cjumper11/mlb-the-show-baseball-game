// On-screen controls for phones and tablets: a thumb drags the aim anywhere on the field, the other thumb swings or throws.
import { $, cls, el, show, text } from './dom.js';

export const TOUCH_CSS = `
.nd-touch{position:absolute;inset:0;pointer-events:none}
.nd-touch button{position:absolute;pointer-events:auto;touch-action:none;border-radius:50%;font-weight:800;line-height:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none;
 transition:transform .08s,opacity .15s;color:var(--ink);border:3px solid rgba(8,13,24,.7);box-shadow:0 0 0 2px var(--b),0 6px 22px rgba(0,0,0,.45)}
.nd-touch button small{font-size:11px;font-weight:700;opacity:.75}
.nd-touch .main{--b:#ffd451;background:#ffd451;width:112px;height:112px;font-size:23px;right:calc(16px + env(safe-area-inset-right,0px));bottom:calc(22px + env(safe-area-inset-bottom,0px))}
.nd-touch .pow{--b:#ff8a3d;background:#ff8a3d;width:76px;height:76px;font-size:16px;right:calc(140px + env(safe-area-inset-right,0px));bottom:calc(18px + env(safe-area-inset-bottom,0px))}
.nd-touch .main.throw{--b:#7ff0d0;background:#7ff0d0}
.nd-touch button.down{transform:scale(.9)}.nd-touch button.wait{opacity:.45}
.nd-touch .tip{position:absolute;left:calc(18px + env(safe-area-inset-left,0px));bottom:calc(34px + env(safe-area-inset-bottom,0px));width:120px;font-size:14px;font-weight:700;line-height:1.3;color:#eef2f8;text-shadow:0 1px 3px #000,0 0 8px #000}
.nd-touch .tip b{color:var(--gold)}

/* the rest of the overlay makes room for thumbs */
.nd.touch .nd-hint,.nd.touch .nd-skip,.nd.touch .nd-pitches kbd{display:none}
.nd.touch .nd-card{bottom:auto;width:auto;min-width:0;padding:.35em .7em .4em;border-bottom-width:.18em;top:6.7em}
.nd.touch .nd-card.off{transform:translateY(-.6em)}
.nd.touch .nd-card .role,.nd.touch .nd-rate,.nd.touch .nd-card .od{display:none}
.nd.touch .nd-card .nm{font-size:1.1em;margin:0}.nd.touch .nd-card .ln{font-size:.9em;color:var(--dim)}
.nd.touch .nd-fat{margin-top:.15em;grid-template-columns:3.6em auto}.nd.touch .nd-fat span:first-child{display:none}
.nd.touch .nd-icon{width:44px;height:44px}
.nd.touch .nd-btn,.nd.touch .nd-seg button{min-height:44px}
/* upright phone */
.nd.touch.tall{font-size:12px!important}
.nd.tall .nd-dock{bottom:calc(150px + env(safe-area-inset-bottom,0px));width:calc(100vw - 24px);max-width:34em}
.nd.tall .nd-read{top:10.6em;right:1em}.nd.tall .nd-bug{left:1em}.nd.tall .nd-top{right:1em}
.nd.tall .nd-card.l{left:1em}.nd.tall .nd-card.r{right:1em}
.nd.touch .nd-read dd{white-space:nowrap}
.nd.tall .nd-call{width:max-content;top:17.5em;max-width:calc(100vw - 24px);padding-left:.8em;padding-right:.8em;white-space:normal}.nd.tall .nd-call.big .t{font-size:2.5em}.nd.tall .nd-call.hr .t{font-size:3.4em}
.nd.tall .nd-pitches{grid-template-columns:1fr 1fr}.nd.tall .nd-pitches button{min-height:44px}
.nd.tall .nd-how{grid-template-columns:1fr;gap:.6em}.nd.tall .nd-box{padding:1.2em 1.1em}.nd.tall .nd-break .nd-box{min-width:0;width:calc(100vw - 24px)}
.nd.tall .nd-boxes{grid-template-columns:1fr;gap:.8em}.nd.tall .nd-line{font-size:1em}.nd.tall .nd-line td:first-child{padding-right:.5em}
.nd.tall .nd-title{padding:0 18px;background:linear-gradient(0deg,rgba(5,9,18,.94) 0,rgba(5,9,18,.8) 55%,rgba(5,9,18,.15) 100%);justify-content:flex-end;padding-bottom:calc(26px + env(safe-area-inset-bottom,0px))}
.nd.tall .nd-title h1{font-size:6em}.nd.tall .nd-title .nd-diff{width:100%}.nd.tall .nd-title .nd-diff button{min-height:46px}.nd.tall .nd-how{max-width:100%}
.nd.tall .nd-time,.nd.tall .lefty .nd-time{top:max(68.5%,calc(100% - 262px - env(safe-area-inset-bottom,0px)));width:17em}.nd.tall .nd-time{right:1em}.nd.tall .lefty .nd-time{right:auto;left:1em}
.nd.tall .nd-time .lb{display:none}.nd.tall .nd-time:not(.best) .w{font-size:1.55em}
.nd.tall .lefty .nd-read{top:10.6em;left:1em;right:auto}
/* phone on its side */
.nd.flat .nd-box[aria-label=Paused]{display:flex;flex-direction:column}.nd.flat .nd-box[aria-label=Paused]>*{flex:none}.nd.flat .nd-box[aria-label=Paused] :is(.nd-how,.nd-how~.sub){order:2}.nd.flat .nd-box[aria-label=Paused] .nd-row{margin-bottom:1em}
.nd.touch.flat .nd-dock{bottom:.7em;width:min(33em,calc(100vw - 460px))}
.nd.touch.flat .nd-pitches{grid-template-columns:1fr 1fr}
.nd.touch.flat .nd-card.r{right:auto;left:14.6em;top:6.7em}.nd.touch.flat .nd-read{top:5.6em}
.nd.touch.flat .nd-time{top:11.3em;width:16em}.nd.touch.flat .lefty .nd-time{top:16em}.nd.touch.flat .lefty .nd-read{top:10.4em}
.nd.touch.flat .nd-title h1{font-size:3em}.nd.touch.flat .nd-title h1 span{display:inline;margin-left:.25em}.nd.touch.flat .nd-title .lead{margin:.4em 0 .6em}.nd.touch.flat .nd-title .nd-set{margin-top:.6em;display:flex;flex-wrap:wrap;gap:.5em 1.6em}
.nd.touch.flat .nd-touch .tip{bottom:18px;width:150px}
`;

/** onPress(kind) runs on finger down, so a swing carries no extra delay. */
export function createTouch(root, { onPress, onEnable }) {
  const box = el(`<div class="nd-touch" hidden><div class="tip"></div>
    <button class="pow" tabindex="-1" aria-label="Power swing">Power</button>
    <button class="main" tabindex="-1"><span></span><small></small></button></div>`, root);
  const main = $(box, '.main'), pow = $(box, '.pow'), tip = $(box, '.tip'), word = $(main, 'span'), sub = $(main, 'small');
  let on = false, seen = 0;
  const bind = (b, kind) => {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); cls(b, 'down', true); onPress(kind, e.timeStamp); });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => cls(b, 'down', false));
    b.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false }); // no zoom, no delayed click
  };
  bind(main, 'normal'); bind(pow, 'power');

  return {
    get on() { return on; },
    /** Turned on by the first finger on the screen, or straight away on a phone. */
    enable() { if (on) return; on = true; cls(root, 'touch', true); onEnable(); },
    notePitch() { seen++; },
    update(s, playing) {
      show(box, on && playing && !!s && s.phase !== 'inPlay' && s.phase !== 'halfBreak');
      if (!on || !s) return;
      const bat = s.userRole === 'bat', m = s.meter, live = s.phase === 'prePitch' || s.phase === 'windup' || s.phase === 'pitch' || (bat && s.phase === 'result' && !s.swing && s.phaseT < 0.35); // a late swing is still answered then
      show(pow, bat && live && !s.derby && !s.lesson);
      cls(main, 'throw', !bat);
      if (!live) { text(word, 'Next'); text(sub, ''); cls(main, 'wait', false); show(tip, false); return; }
      text(word, bat ? 'Swing' : m.active ? 'Stop' : 'Throw');
      text(sub, bat ? '' : m.active ? 'in the band' : '');
      cls(main, 'wait', bat ? s.phase !== 'pitch' && s.phase !== 'result' : s.phase !== 'prePitch'); cls(pow, 'wait', s.phase !== 'pitch');
      const teach = seen < 4 || !!s.lesson;
      show(tip, teach);
      if (teach) { const h = s.lesson && !s.lesson.aiming ? '<b>Swing</b> as the ring closes on the cross' : bat && s.derby && seen % 2 === 0 ? 'Only <b>home runs</b> count. 10 outs' : bat && s.difficulty === 'rookie' && s.phase === 'pitch' ? '<b>Swing</b> as the ring closes on the cross' : bat ? '<b>Drag anywhere</b> to move the circle' : '<b>Drag anywhere</b> to aim the pitch'; if (tip._h !== h) { tip._h = h; tip.innerHTML = h; } }
    },
  };
}
