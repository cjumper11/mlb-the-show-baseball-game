// What the player did this game, for the final card: every swing on a timing strip, one thing to try, the best hit and the best pitch.
import { esc } from './dom.js';
import { storage } from './util.js';

export const REPORT_CSS = `
.nd-rep{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:.5em 1.8em;margin:0 0 1.1em;align-items:start}
.nd-rep h4{margin:0 0 .5em;font-size:1em}.nd-rep p{margin:.5em 0 0;font-weight:600}
.nd-strip{position:relative;height:2em;border-radius:.3em;background:linear-gradient(90deg,rgba(95,180,255,.22),rgba(95,180,255,.05) 50%,rgba(255,138,61,.05) 50%,rgba(255,138,61,.22))}
.nd-strip i{position:absolute;top:0;bottom:0;left:40%;width:20%;background:rgba(127,240,208,.28);border-radius:.2em}
.nd-strip u{position:absolute;top:50%;width:.62em;height:.62em;margin:-.31em 0 0 -.31em;border-radius:50%;border:.12em solid #eef2f8}
.nd-strip u.hit{background:var(--gold);border-color:var(--gold)}
.nd-ends{display:flex;justify-content:space-between;color:var(--dim);font-weight:600;font-size:.85em;margin-top:.3em}
.nd-rep dl{display:grid;grid-template-columns:1fr 1fr;gap:.45em 1.2em;margin:0}.nd-rep dt{color:var(--dim);font-weight:600;font-size:.9em}.nd-rep dd{margin:0;font-weight:800;font-size:1.15em}
.nd.tall .nd-rep{grid-template-columns:minmax(0,1fr)}
.nd.tall .nd-box:has(.nd-rep),.nd.flat .nd-box:has(.nd-rep){display:flex;flex-direction:column}.nd:is(.tall,.flat) .nd-box:has(.nd-rep)>*{flex:none}.nd:is(.tall,.flat) .nd-box:has(.nd-rep) .nd-boxes{order:1;margin-top:1.2em}
`;
const SPAN = 150, GOOD = 30; // ms shown either side of perfect, and the band the game calls on time
const NEXT = { rookie: 'Veteran', veteran: 'Legend' };
const LEVEL = { rookie: 'Rookie', veteran: 'Veteran', legend: 'Legend' };
const median = (a) => { const b = [...a].sort((x, y) => x - y), n = b.length >> 1; return b.length % 2 ? b[n] : (b[n - 1] + b[n]) / 2; };

/** One sentence the player can use next game. errs: ms per swing, negative = early. */
export function advice(errs) {
  if (errs.length < 4) return 'Swing at more strikes next time to see your timing here.';
  const m = Math.round(median(errs)), on = errs.filter((e) => Math.abs(e) <= GOOD).length, share = `${on} of ${errs.length} swings on time.`;
  if (Math.abs(m) >= 12) return `${share} You are usually ${Math.abs(m)} ms ${m < 0 ? 'early, so wait a touch longer' : 'late, so start a touch sooner'}.`;
  return on >= errs.length * 0.6 ? `${share} That is a hitter's eye.` : `${share} You miss early and late about equally, so watch for the change of speed.`;
}

export function createReport(nameOf) {
  let swings = [], best = null, pitches = new Map(), ks = 0, last = null, ball = null, type = null;
  return {
    reset() { swings = []; best = null; pitches = new Map(); ks = 0; last = ball = type = null; },
    /** e: a game event, s: the state after it, bats: whether the user is hitting */
    note(e, s, bats) {
      if (e.type === 'pitchReleased') type = e.pitchType;
      else if (e.type === 'swing' && bats && s.swing) { last = { ms: s.swing.err * 1000, hit: false }; swings.push(last); }
      else if (e.type === 'contact' && bats) ball = { mph: e.exitVelo, ft: 0 };
      else if (e.type === 'hitResult' && bats) {
        if (last) last.hit = e.kind === 'hit';
        if (ball && e.kind !== 'foul' && (!best || ball.mph > best.mph)) best = { ...ball, ft: e.distance ?? 0 };
        ball = null;
      } else if (!bats && type && (e.type === 'whiff' || e.type === 'swing')) {
        const p = pitches.get(type) ?? { swings: 0, misses: 0 }; pitches.set(type, p);
        if (e.type === 'swing') p.swings++; else p.misses++;
      } else if (e.type === 'strikeout' && !bats) ks++;
    },
    swings: () => swings,
    /** Call once, when the game ends: it also saves the player's record. */
    html(s) {
      const errs = swings.map((w) => w.ms), top = [...pitches].filter(([, p]) => p.misses > 0).sort((a, b) => b[1].misses - a[1].misses)[0];
      const dots = swings.map((w) => `<u class="${w.hit ? 'hit' : ''}" style="left:${(50 + 50 * Math.max(-0.97, Math.min(0.97, w.ms / SPAN))).toFixed(1)}%"></u>`).join('');
      const lead = s.teams.away.runs - s.teams.home.runs, up = lead >= 4 && NEXT[s.difficulty];
      // Saved on this device: the hardest hit ever, and wins and losses on each level.
      const old = +storage.get('best.hit', 0) || 0, record = best && best.mph > old; if (record) storage.set('best.hit', best.mph);
      let [w, l] = String(storage.get(`record.${s.difficulty}`, '0-0')).split('-').map((v) => +v || 0); if (lead > 0) w++; else l++;
      storage.set(`record.${s.difficulty}`, `${w}-${l}`);
      const row = (t, d) => `<div><dt>${t}</dt><dd>${d}</dd></div>`;
      return `<div class="nd-rep nd-num"><div><h4>Your swings</h4><div class="nd-strip" role="img" aria-label="${esc(advice(errs))}"><i></i>${dots}</div><div class="nd-ends"><span>Early</span><span>On time</span><span>Late</span></div><p>${esc(advice(errs))}</p></div>
<dl>${best ? row('Hardest hit', `${best.mph} mph${best.ft > 0 ? `, ${Math.round(best.ft)} ft` : ''}${record && old ? ', your best yet' : ''}`) : ''}${top ? row('Best pitch', `${esc(nameOf(top[0]))}, ${top[1].misses} miss${top[1].misses === 1 ? '' : 'es'}`) : ''}${up ? row('Next', `You are ready for ${up}`) : ks ? row('Strikeouts thrown', ks) : ''}${row(`Your record on ${LEVEL[s.difficulty] ?? 'this level'}`, `${w} win${w === 1 ? '' : 's'}, ${l} loss${l === 1 ? '' : 'es'}`)}</dl></div>`;
    },
  };
}
