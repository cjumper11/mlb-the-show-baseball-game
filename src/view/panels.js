// Full-screen panels: title, pause, between innings, final box score.
import { $, choice, el, esc, show } from './dom.js';
import { ordinal } from './hud.js';
import { storage } from './util.js';

const HOW = `<div class="nd-how"><div><h3>At the plate</h3><p>Move the mouse to put the gold circle where the ball will cross. On Rookie a white cross marks the spot: swing as the ring closes on it.</p><p><kbd>Left click</kbd> or <kbd>Space</kbd> swings. <kbd>Right click</kbd> or <kbd>Shift</kbd> swings for power with a smaller circle, shown by the dashed ring.</p><p>Your aim locks when you click. Swing just before the ball reaches the plate: too early or too late means weak contact or a miss. Let bad pitches go by.</p></div>
<div><h3>On the mound</h3><p>Choose a pitch with <kbd>1</kbd> to <kbd>4</kbd> and aim with the mouse.</p><p>Click once to start the meter and again to stop it in the striped band. Missing the band costs accuracy.</p><p>Red in the strike zone is where he hits best, blue is where he struggles.</p><p>The bar under each pitch shows how ready the hitter is for it. Change speed and location to fool him.</p><p>A tired arm loses speed and control.</p></div></div>
<p class="sub"><b>Esc</b> or <b>P</b> pauses, <b>M</b> mutes, <b>Enter</b> skips a wait. Fielding and running are automatic: click during a play to speed it up.</p>`;
const HOW_TOUCH = `<div class="nd-how"><div><h3>At the plate</h3><p>Drag a thumb anywhere to move the gold circle to where the ball will cross. On Rookie a white cross marks the spot.</p><p>Press <kbd>Swing</kbd> just before the ball reaches the plate, as the ring closes. <kbd>Power</kbd> hits harder with a smaller circle, shown by the dashed ring.</p><p>Too early or too late means weak contact or a miss. Let bad pitches go by.</p></div>
<div><h3>On the mound</h3><p>Pick a pitch and drag to aim it.</p><p>Press <kbd>Throw</kbd> to start the meter and <kbd>Stop</kbd> in the striped band. Missing the band costs accuracy.</p><p>Red in the strike zone is where he hits best, blue is where he struggles.</p><p>The bar under each pitch shows how ready the hitter is for it. Change speed and location to fool him.</p><p>A tired arm loses speed and control.</p></div></div>
<p class="sub">Fielding and running are automatic. Tap the field during a play to speed it up.</p>`;
const QUALITY = '<span>Graphics</span><div class="nd-seg" data-k="q"><button data-v="auto">Auto</button><button data-v="low">Low</button><button data-v="high">High</button></div>';
const SOUND = '<span>Sound</span><div class="nd-seg" data-k="snd"><button data-v="on">On</button><button data-v="off">Off</button></div>';

export function lineScore(s) {
  const a = s.teams.away, h = s.teams.home, n = Math.max(s.innings ?? 3, a.lineScore.length, h.lineScore.length, s.inning);
  const cols = Array.from({ length: n }, (_, i) => i).slice(-7);
  const row = (t, home) => `<tr><td style="--c:${esc(t.primary)}">${esc(t.name)}</td>${cols.map((i) => `<td>${t.lineScore[i] ?? (home && s.winner === 'home' && i === s.inning - 1 ? 'X' : '-')}</td>`).join('')}<td class="tot">${t.runs}</td><td>${t.hits}</td>${t.errors != null ? `<td>${t.errors}</td>` : ''}</tr>`;
  return `<table class="nd-line nd-num"><tr><th></th>${cols.map((i) => `<th>${i + 1}</th>`).join('')}<th>R</th><th>H</th>${a.errors != null ? '<th>E</th>' : ''}</tr>${row(a, false)}${row(h, true)}</table>`;
}
function boxScore(s) {
  const bs = s.boxScore;
  if (!bs?.away?.batters) return '';
  const side = (k) => {
    const b = bs[k], p = b.pitcher;
    return `<div><h4>${esc(s.teams[k].name)}</h4><table class="nd-num"><tr><th></th><th>AB</th><th>R</th><th>H</th><th>RBI</th><th>BB</th><th>K</th><th>HR</th></tr>${b.batters.map((x) => `<tr><td>${esc(x.name)}<small>${esc(x.pos)}</small></td><td>${x.ab}</td><td>${x.r}</td><td>${x.h}</td><td>${x.rbi}</td><td>${x.bb}</td><td>${x.k}</td><td>${x.hr}</td></tr>`).join('')}</table>
    ${p ? `<p class="pt nd-num">${esc(p.name)}: ${esc(p.ip)} IP, ${p.h} H, ${p.r} R, ${p.bb} BB, ${p.k} K, ${p.pitches} pitches</p>` : ''}</div>`;
  };
  return `<div class="nd-boxes">${side('away')}${side('home')}</div>`;
}

export function createPanels(root, { audio, onQuality, onSound, getSettings }) {
  let onStart = null, diff = storage.get('difficulty', 'rookie'), pause = null, over = null, brk = null, touch = false;
  if (!['rookie', 'veteran', 'legend'].includes(diff)) diff = 'rookie';
  const settings = (n) => {
    const q = choice($(n, '[data-k=q]'), (v) => { audio.ui(); onQuality(v); });
    const snd = choice($(n, '[data-k=snd]'), (v) => { if ((v === 'off') !== getSettings().muted) onSound(); audio.ui(); });
    n._sync = () => { const s = getSettings(); q(s.quality); snd(s.muted ? 'off' : 'on'); };
    n._sync();
  };
  const title = el(`<div class="nd-title" hidden><div data-p="main"><h1>Night<span>Duel</span></h1><p class="lead">Three innings under the lights. You bat first, then take the mound.</p>
    <div class="nd-diff"><button data-v="rookie"><u></u><b>Rookie</b><span>Shows where and when to swing</span></button><button data-v="veteran"><u></u><b>Veteran</b><span>Faster, with a late hint of the spot</span></button><button data-v="legend"><u></u><b>Legend</b><span>No help, fast and sharp</span></button></div>
    <div class="nd-row"><button class="nd-btn go" data-k="play">Play ball</button><button class="nd-btn" data-k="moments">Clutch moments</button><button class="nd-btn" data-k="derby">Home run derby</button><button class="nd-btn" data-k="how">How to play</button></div><div class="nd-set">${QUALITY}${SOUND}</div></div>
    <div data-p="how" hidden class="nd-box" style="width:max-content"><h2>How to play</h2><p class="sub">Win the duel with timing and location.</p><div data-k="howtext">${HOW}</div><div class="nd-row"><button class="nd-btn go" data-k="back">Got it</button><button class="nd-btn" data-k="lesson">Practice swings</button></div></div></div>`, root);
  const main = $(title, '[data-p=main]'), how = $(title, '[data-p=how]');
  choice($(title, '.nd-diff'), (v) => { diff = v; storage.set('difficulty', v); audio.ui(); })(diff);
  $(title, '[data-k=play]').addEventListener('click', () => { audio.unlock(); audio.ui('ok'); onStart?.({ difficulty: diff }); });
  $(title, '[data-k=derby]').addEventListener('click', () => { audio.unlock(); audio.ui('ok'); onStart?.({ difficulty: diff, mode: 'derby' }); });
  $(title, '[data-k=moments]').addEventListener('click', () => { audio.unlock(); audio.ui(); onStart?.({ difficulty: diff, mode: 'moments' }); });
  $(title, '[data-k=how]').addEventListener('click', () => { audio.ui(); show(main, false); show(how, true); $(how, 'button').focus(); });
  $(title, '[data-k=lesson]').addEventListener('click', () => { audio.unlock(); audio.ui('ok'); onStart?.({ difficulty: 'rookie', mode: 'lesson' }); });
  $(title, '[data-k=back]').addEventListener('click', () => { audio.ui(); show(how, false); show(main, true); $(title, '[data-k=how]').focus(); });
  settings(title);
  const drop = (n) => { n?.remove(); return null; };

  return {
    setTouch() { touch = true; $(title, '[data-k=howtext]').innerHTML = HOW_TOUCH; },
    title(cb) { onStart = cb; this.closeAll(); title._sync(); show(main, true); show(how, false); show(title, true); $(title, '[data-k=play]').focus({ preventScroll: true }); },
    closeAll() { show(title, false); pause = drop(pause); over = drop(over); brk = drop(brk); },
    get blocking() { return !title.hidden || !!pause || !!over; },
    sync() { title._sync(); pause?._sync(); },
    pause(on, cb, state) {
      pause = drop(pause);
      if (!on) return;
      pause = el(`<div class="nd-shade"><div class="nd-box" role="dialog" aria-label="Paused"><h2>Paused</h2><p class="sub">${state?.lesson ? 'Swing practice' : state?.derby ? `Home run derby: ${state.derby.homers} home run${state.derby.homers === 1 ? '' : 's'}, ${state.derby.limit - state.derby.outs} outs left` : state ? `${state.half === 'top' ? 'Top' : 'Bottom'} of the ${ordinal(state.inning)}, ${esc(state.teams.away.abbr)} ${state.teams.away.runs}, ${esc(state.teams.home.abbr)} ${state.teams.home.runs}` : ''}</p>${touch ? HOW_TOUCH : HOW}<div class="nd-set">${QUALITY}${SOUND}</div><div class="nd-row"><button class="nd-btn go" data-k="resume">Resume</button><button class="nd-btn" data-k="quit">Quit to title</button></div></div></div>`, root);
      settings(pause);
      $(pause, '[data-k=resume]').addEventListener('click', () => { audio.ui('ok'); cb?.onResume?.(); });
      $(pause, '[data-k=quit]').addEventListener('click', () => { audio.ui(); cb?.onQuit?.(); });
      $(pause, '[data-k=resume]').focus({ preventScroll: true });
    },
    inningBreak(state, onSkip) {
      brk = drop(brk);
      if (!state) return;
      const bat = state.userRole === 'bat';
      brk = el(`<div class="nd-break"><div class="nd-box"><h2>${state.half === 'top' ? 'Top' : 'Bottom'} of the ${ordinal(state.inning)}</h2><p class="sub">${bat ? 'You are batting' : 'You are pitching'}</p>${lineScore(state)}<p class="sub" style="margin:0">Leading off: ${esc(state.batter?.name)}</p></div></div>`, root);
      $(brk, '.nd-box').addEventListener('click', onSkip);
    },
    get hasBreak() { return !!brk; },
    gameOver(state, onRematch, onMenu, report) {
      if (over) return;
      const won = state.winner === 'away', a = state.teams.away, h = state.teams.home;
      over = el(`<div class="nd-shade"><div class="nd-box" role="dialog" aria-label="Game over"><h2>${won ? 'You win' : 'You lose'}, ${Math.max(a.runs, h.runs)} to ${Math.min(a.runs, h.runs)}</h2><p class="sub">Final${state.inning !== (state.innings ?? 3) ? `, ${state.inning} innings` : ''}</p>${lineScore(state)}${report?.() ?? ''}${boxScore(state)}<div class="nd-row"><button class="nd-btn go" data-k="rematch">Rematch</button><button class="nd-btn" data-k="menu">Change difficulty</button></div></div></div>`, root);
      $(over, '[data-k=rematch]').addEventListener('click', () => { audio.ui('ok'); onRematch(); });
      $(over, '[data-k=menu]').addEventListener('click', () => { audio.ui(); onMenu(); });
      $(over, '[data-k=rematch]').focus();
    },
  };
}
