// Clutch moments: the list with its stars, the goal shown during play, and the card at the end.
import { $, cls, el, esc, show, text } from './dom.js';
import { storage } from './util.js';

export const MOMENTS_CSS = `
.nd-stars{display:inline-flex;gap:.12em;color:#4a5a78;letter-spacing:0}.nd-stars i{font-style:normal}.nd-stars i.on{color:var(--gold)}
.nd-moments{width:46em}.nd-mlist{display:grid;grid-template-columns:1fr 1fr;gap:.6em;margin:0 0 1.2em}
.nd-mlist button{position:relative;display:block;text-align:left;background:#141d31;border:1px solid #2d3b5a;border-radius:.4em;padding:.75em .9em .8em}
.nd-mlist button:hover{border-color:var(--gold)}.nd-mlist b{display:block;font-size:1.2em;padding-right:3.6em}.nd-mlist .nd-stars{position:absolute;right:.7em;top:.55em;font-size:1.25em;line-height:1.1}
.nd-mlist span.t,.nd-mlist span.g{display:block;font-weight:600;line-height:1.3;margin-top:.2em}.nd-mlist span.t{color:var(--dim)}.nd-mlist span.g{font-weight:700;color:#dfe7f3}
.nd-goal{position:absolute;left:1.2em;top:7.1em;padding:.35em .75em .4em;font-weight:700}.nd-goal span{color:var(--gold);margin-right:.45em}
.nd.moment:not(.tall) .nd-read,.nd.moment:not(.tall) .nd-time{margin-top:2.7em}
.nd-mend .nd-stars{font-size:3em;margin:0 0 .3em}
.nd.tall .nd-moments{width:auto}.nd.tall .nd-mlist{grid-template-columns:1fr}.nd.tall .nd-goal{left:1em;top:10.4em}.nd.touch.flat .nd-goal{top:10.4em}
.nd.touch.flat .nd-moments{width:62em}.nd.touch.flat .nd-mlist{gap:.45em;margin-bottom:.7em}.nd.touch.flat .nd-mlist button{padding:.5em .9em .55em}
`;
const RANK = { rookie: 1, veteran: 2, legend: 3 }, LEVEL = ['', 'Rookie', 'Veteran', 'Legend'];
const best = (id) => Math.min(3, +storage.get('moment.' + id, 0) || 0);
const stars = (n) => `<span class="nd-stars" role="img" aria-label="${n} of 3 stars">${[1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}">★</i>`).join('')}</span>`;

export function createMoments(root, { list, click }) {
  const goal = el('<div class="nd-goal nd-panel" hidden><span>Goal</span><b></b></div>', root), ask = $(goal, 'b');
  let open = null, end = null;
  const close = () => { open?.remove(); end?.remove(); open = end = null; };
  return {
    close,
    get blocking() { return !!open || !!end; },
    /** Choose one. onPick(id), onBack(). */
    choose(difficulty, onPick, onBack) {
      close();
      const total = list.reduce((n, m) => n + best(m.id), 0);
      open = el(`<div class="nd-shade"><div class="nd-box nd-moments" role="dialog" aria-label="Clutch moments"><h2>Clutch moments</h2>
        <p class="sub">One situation, one goal, about a minute each. Rookie earns one star, Veteran two, Legend three. You have ${total} of ${list.length * 3}.</p>
        <div class="nd-mlist">${list.map((m) => `<button data-v="${m.id}"><b>${esc(m.name)}</b>${stars(best(m.id))}<span class="t">${esc(m.text)}</span><span class="g">${esc(m.ask)}</span></button>`).join('')}</div>
        <button class="nd-btn" data-k="back">Back</button></div></div>`, root);
      for (const b of open.querySelectorAll('.nd-mlist button')) b.addEventListener('click', () => { click('ok'); const id = b.dataset.v; close(); onPick(id); });
      $(open, '[data-k=back]').addEventListener('click', () => { click(); close(); onBack(); });
      $(open, '.nd-mlist button').focus({ preventScroll: true });
      open.dataset.level = difficulty;
    },
    update(s) {
      const m = s?.moment; show(goal, !!m && m.won === null && s.phase !== 'gameOver' && !root.classList.contains('replaying'));
      if (m) text(ask, m.goal === 'strikeouts' && s.boxScore ? `${m.ask} (${Math.min(m.need, s.boxScore.away.pitcher.k)} so far)` : m.ask);
      cls(root, 'moment', !!m);
    },
    /** Shown once the moment is decided. */
    finish(s, onAgain, onList, onMenu) {
      if (end) return;
      const m = s.moment, n = RANK[s.difficulty] ?? 1, had = best(m.id), now = m.won ? Math.max(had, n) : had;
      if (now > had) storage.set('moment.' + m.id, now);
      const line = m.won ? (now > had ? `Cleared on ${LEVEL[n]}.${n < 3 ? ` ${LEVEL[n + 1]} is worth ${n + 1} stars.` : ' That is all three stars.'}` : `Cleared again on ${LEVEL[n]}.`) : `You needed to ${m.ask[0].toLowerCase()}${m.ask.slice(1)}. ${had ? `Your best is still ${LEVEL[had]}.` : 'The same spot is waiting for you.'}`;
      end = el(`<div class="nd-shade"><div class="nd-box nd-mend" role="dialog" aria-label="Moment over"><h2>${m.won ? 'You came through' : 'Not this time'}</h2><p class="sub">${esc(m.name)}</p>${stars(now)}<p class="sub">${esc(line)}</p>
        <div class="nd-row"><button class="nd-btn go" data-k="again">${m.won ? 'Play it again' : 'Try again'}</button><button class="nd-btn" data-k="list">More moments</button><button class="nd-btn" data-k="menu">Main menu</button></div></div></div>`, root);
      const on = (k, f, tone) => $(end, `[data-k=${k}]`).addEventListener('click', () => { click(tone); f(); });
      on('again', onAgain, 'ok'); on('list', onList); on('menu', onMenu);
      $(end, m.won ? '[data-k=list]' : '[data-k=again]').focus();
    },
  };
}
