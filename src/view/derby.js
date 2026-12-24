// Home run derby overlay: a counter in place of the score bug, and the final card with a saved best.
import { $, cls, el, esc, show, text } from './dom.js';
import { storage } from './util.js';

export const DERBY_CSS = `
.nd.derby .nd-bug,.nd.derby .nd-card{display:none}
.nd-derby{position:absolute;left:1.2em;top:1.1em;display:flex;align-items:stretch}
.nd-derby .hr{background:var(--gold);color:var(--ink);padding:.2em .7em .3em;border-radius:.3em 0 0 .3em;text-align:center;min-width:5em}
.nd-derby .hr b{display:block;font-size:3em;line-height:1;font-weight:800}.nd-derby .hr span{font-weight:700;font-size:.9em}
.nd-derby .hr.pop b{animation:nd-hr .45s cubic-bezier(.2,1.6,.4,1)}@keyframes nd-hr{from{transform:scale(1.7)}to{transform:none}}
.nd-derby .in{padding:.5em .9em;display:grid;gap:.42em;align-content:center;font-weight:700}
.nd-derby .row{display:flex;gap:.6em;align-items:center;white-space:nowrap}.nd-derby .row span{color:var(--dim)}
.nd-derby .outs{display:flex;gap:.24em}.nd-derby .outs u{width:.72em;height:.72em;border-radius:.12em;border:.12em solid #64738c;display:block}.nd-derby .outs u.on{background:#ff6b57;border-color:#ff6b57}
.nd-tally{display:grid;grid-template-columns:repeat(3,auto);gap:.2em 2em;margin:0 0 1.2em;justify-content:start}.nd-tally dt{grid-row:2;color:var(--dim);font-weight:600}.nd-tally dd{grid-row:1;margin:0;font-size:2.4em;font-weight:800;line-height:1}
.nd-tally dd small{font-size:.45em;color:var(--dim);margin-left:.2em}.nd-tally dd.top{color:var(--gold)}
.nd.tall .nd-derby{left:1em;top:1em}
`;

export function createDerbyHud(root) {
  const box = el(`<div class="nd-derby nd-panel nd-num" hidden><div class="hr"><b>0</b><span>Home runs</span></div><div class="in">
    <div class="row"><span>Outs</span><div class="outs">${'<u></u>'.repeat(10)}</div></div><div class="row"><span>Longest</span><b data-k="long">-</b></div></div></div>`, root);
  const hr = $(box, '.hr'), num = $(hr, 'b'), outs = [...box.querySelectorAll('.outs u')], long = $(box, '[data-k=long]');
  let end = null, homers = 0;
  const key = (d) => 'derby.' + d;
  return {
    close() { end?.remove(); end = null; },
    get blocking() { return !!end; },
    update(s) {
      const d = s?.derby;
      cls(root, 'derby', !!d); show(box, !!d && s.phase !== 'gameOver');
      if (!d) return;
      if (d.homers !== homers) { const up = d.homers > homers; homers = d.homers; text(num, String(homers)); if (up) { cls(hr, 'pop', false); void hr.offsetWidth; cls(hr, 'pop', true); } }
      for (let i = 0; i < outs.length; i++) cls(outs[i], 'on', i < d.outs);
      text(long, d.longest ? `${d.longest} ft` : '-');
    },
    /** Shown once the round is over. */
    finish(s, onAgain, onMenu, click) {
      if (end) return;
      const d = s.derby, best = +storage.get(key(s.difficulty), 0) || 0, record = d.homers > best;
      if (record) storage.set(key(s.difficulty), d.homers);
      const level = { rookie: 'Rookie', veteran: 'Veteran', legend: 'Legend' }[s.difficulty];
      end = el(`<div class="nd-shade"><div class="nd-box" role="dialog" aria-label="Derby over"><h2>${d.homers} home run${d.homers === 1 ? '' : 's'}</h2>
        <p class="sub">${record ? (best ? `A new best on ${level}. The old one was ${best}.` : `Your first best on ${level}.`) : `Your best on ${level} is ${best}.`}</p>
        <dl class="nd-tally nd-num"><dd class="${d.longest >= 450 ? 'top' : ''}">${d.longest || '-'}<small>ft</small></dd><dd>${d.homers ? Math.round(d.total / d.homers) : '-'}<small>ft</small></dd><dd>${d.bestStreak}</dd><dt>Longest</dt><dt>Average</dt><dt>Most in a row</dt></dl>
        <p class="sub">${esc(s.batter?.name ?? '')}, ${esc(s.teams.away.name)}</p>
        <div class="nd-row"><button class="nd-btn go" data-k="again">Swing again</button><button class="nd-btn" data-k="menu">Main menu</button></div></div></div>`, root);
      $(end, '[data-k=again]').addEventListener('click', () => { click('ok'); onAgain(); });
      $(end, '[data-k=menu]').addEventListener('click', () => { click(); onMenu(); });
      $(end, '[data-k=again]').focus();
    },
  };
}
