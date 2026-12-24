// In-game overlay: score bug, player cards, pitching console, timing gauge, call-outs.
import { $, cls, cssVar, el, scaleX, show, slide, text } from './dom.js';
import { clamp, storage } from './util.js';

const ICON = {
  pause: '<svg viewBox="0 0 20 20"><path fill="currentColor" d="M4 3h4v14H4zM12 3h4v14h-4z"/></svg>',
  on: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2"><path fill="currentColor" d="M2 7h4l5-4v14l-5-4H2z"/><path d="M14 6.5q3 3.5 0 7"/></svg>',
  off: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2"><path fill="currentColor" d="M2 7h4l5-4v14l-5-4H2z"/><path d="M13.5 7.5l5 5m0-5l-5 5"/></svg>',
};
const ORD = ['', '1st', '2nd', '3rd'];
export const ordinal = (n) => ORD[n] ?? `${n}th`;
const rate = (id, name) => `<p><span>${name}</span><span class="nd-bar"><s data-b="${id}"></s></span><span class="nd-num" data-n="${id}"></span></p>`;
const HINTS = {
  lesson: '<b>Click</b> or <b>Space</b> when the ring closes on the cross',
  derby: 'Only <b>home runs</b> count. Any other swing is an out<i>|</i><b>10 outs</b> and you are done',
  rookie: 'Aim the circle at the <b>cross</b><i>|</i><b>Click</b> or <b>Space</b> when the ring closes on it',
  bat: '<b>Mouse</b> aim<i>|</i><b>Left click</b> or <b>Space</b> swing<i>|</i><b>Right click</b> or <b>Shift</b> power',
  pit: 'Pick a pitch and <b>aim with the mouse</b>. <b>Click</b> to start the meter, <b>click again</b> in the band',
};

export function createHud(root, { pitchTypes, onPitch, onPause, onMute }) {
  const hud = el('<div hidden></div>', root);
  const bug = el(`<div class="nd-bug nd-panel nd-num"><div class="teams">
    <div class="tm" data-t="away"><b></b><i></i><span></span></div><div class="tm" data-t="home"><b></b><i></i><span></span></div></div>
    <div class="sit"><div><svg viewBox="0 0 36 25"><g stroke-width="1.6"><path data-b="1" d="M18 2l5.5 5.5L18 13l-5.5-5.5z"/><path data-b="2" d="M10 10.5l5.5 5.5-5.5 5.5L4.5 16z"/><path data-b="0" d="M26 10.5l5.5 5.5-5.5 5.5-5.5-5.5z"/></g></svg><div class="inn"></div></div>
    <div class="nd-cnt"><span>B</span><div class="nd-dots b"><u></u><u></u><u></u></div><span>S</span><div class="nd-dots s"><u></u><u></u></div><span>O</span><div class="nd-dots o"><u></u><u></u></div></div></div></div>`, hud);
  const tm = {};
  for (const k of ['away', 'home']) { const r = $(bug, `[data-t=${k}]`); tm[k] = { r, abbr: $(r, 'b'), me: $(r, 'i'), runs: $(r, 'span') }; }
  const bases = [0, 1, 2].map((i) => $(bug, `[data-b="${i}"]`)), inn = $(bug, '.inn');
  const dots = ['b', 's', 'o'].map((k) => [...bug.querySelectorAll(`.nd-dots.${k} u`)]);

  const top = el(`<div class="nd-top"><button class="nd-icon" tabindex="-1" data-k="mute" aria-label="Mute sound" title="Mute (M)">${ICON.on}</button><button class="nd-icon" tabindex="-1" data-k="pause" aria-label="Pause" title="Pause (Esc)">${ICON.pause}</button></div>`, hud);
  const muteBtn = $(top, '[data-k=mute]');
  const keepFocus = (b) => b.addEventListener('mousedown', (e) => e.preventDefault()); // buttons never take keyboard focus from the game
  top.querySelectorAll('button').forEach(keepFocus);
  $(top, '[data-k=pause]').addEventListener('click', () => onPause());
  muteBtn.addEventListener('click', () => onMute());

  const read = el(`<div class="nd-read nd-panel nd-num"><div data-k="pitch"><div class="big"><span></span><small>mph</small></div><div class="sub"></div></div>
    <dl data-k="hit"><dt>Exit speed</dt><dd></dd><dt>Launch</dt><dd></dd><dt data-d>Distance</dt><dd data-d></dd></dl></div>`, hud);
  const rp = $(read, '[data-k=pitch]'), rh = $(read, '[data-k=hit]'), rdd = rh.querySelectorAll('dd'), rdist = rh.querySelectorAll('[data-d]');

  const bat = el(`<div class="nd-card l nd-panel nd-num"><div class="role"><span>At bat</span><span class="h"></span></div><div class="nm"><em></em><span></span></div>
    <div class="ln"><span class="td"></span><span class="od"></span></div><div class="nd-rate"><div>${rate('contact', 'Contact')}${rate('power', 'Power')}${rate('speed', 'Speed')}</div></div></div>`, hud);
  const pit = el(`<div class="nd-card r nd-panel nd-num"><div class="role"><span>Pitching</span><span class="h"></span></div><div class="nm"><em></em><span></span></div>
    <div class="nd-rate"><div>${rate('velocity', 'Velocity')}${rate('control', 'Control')}${rate('stamina', 'Stamina')}</div></div>
    <div class="nd-fat"><span>Energy</span><span class="nd-bar"><s></s></span><span class="pc"></span></div></div>`, hud);
  const card = (c) => ({ c, no: $(c, '.nm em'), nm: $(c, '.nm span'), h: $(c, '.h'), bars: [...c.querySelectorAll('[data-b]')], nums: [...c.querySelectorAll('[data-n]')], who: null, until: 0 });
  const B = card(bat), P = card(pit), today = $(bat, '.td'), order = $(bat, '.od'), fat = $(pit, '.nd-fat'), fatBar = $(fat, 's'), pc = $(pit, '.pc');

  const dock = el('<div class="nd-dock"></div>', hud);
  const time = el('<div class="nd-time nd-panel" hidden><div class="w"><span></span><small class="nd-num"></small></div><div class="more"><div><div class="nd-gauge"><div class="ok"></div><div class="pt"></div></div><div class="lb"><span>Early</span><span>Good</span><span>Late</span></div><div class="why"></div></div></div></div>', hud);
  const tw = $(time, '.w span'), tms = $(time, '.w small'), tpt = $(time, '.pt'), twhy = $(time, '.why');
  const hint = el('<div class="nd-hint nd-panel" hidden></div>', dock);
  const cons = el(`<div class="nd-cons" hidden><div class="nd-pitches"></div>
    <div class="nd-meter nd-panel"><div class="cap"><span></span><span>Accuracy</span></div><div class="nd-track"><div class="fill"></div><div class="win"></div><div class="tgt"></div><div class="pin"></div></div></div></div>`, dock);
  const btns = pitchTypes.map((t, i) => {
    const b = el(`<button tabindex="-1"><kbd>${t.key ?? i + 1}</kbd><span>${t.name}</span><i class="rd"></i></button>`, $(cons, '.nd-pitches'));
    keepFocus(b);
    b.addEventListener('click', () => onPitch(t.id)); b._id = t.id; b._rd = $(b, '.rd');
    return b;
  });
  const cap = $(cons, '.cap span'), win = $(cons, '.win'), tgt = $(cons, '.tgt'), pin = $(cons, '.pin'), fill = $(cons, '.fill');
  const call = el('<div class="nd-call nd-panel" role="status"><div class="t"></div><div class="d nd-num"></div></div>', hud);
  const ct = $(call, '.t'), cd = $(call, '.d');
  const skip = el('<div class="nd-skip nd-panel" hidden>Click or Enter to continue</div>', hud);

  let now = 0, readOff = 0, timeOff = 0, callOff = 0, seenBat = +storage.get('hintBat', 0), seenPit = +storage.get('hintPit', 0), inningKey = 0, hintKind = '', touch = false;

  function player(c, p, team, away) {
    if (!p) return;
    if (c.who !== p) {
      c.who = p; c.until = now + 4.2;
      text(c.no, String(p.number)); text(c.nm, p.name);
      for (const b of c.bars) scaleX(b, clamp((p[b.dataset.b] ?? 0) / 100, 0, 1));
      for (const n of c.nums) text(n, String(p[n.dataset.n] ?? ''));
    }
    cssVar(c.c, '--c', team.primary);
    cls(c.c, 'intro', now < c.until); cls(c.c, 'off', away);
  }
  function setHint(kind) { if (hintKind !== kind) { hintKind = kind; hint.innerHTML = HINTS[kind]; } }

  return {
    root: hud,
    setTouch() { touch = true; },
    setMuted(m) { muteBtn.innerHTML = m ? ICON.off : ICON.on; muteBtn.setAttribute('aria-label', m ? 'Unmute sound' : 'Mute sound'); },
    reset() { B.who = P.who = null; inningKey = 0; readOff = timeOff = callOff = 0; cls(read, 'on', false); cls(call, 'on', false); },
    pitchRead(mph, name) { show(rp, true); show(rh, false); text($(rp, '.big span'), String(Math.round(mph))); text($(rp, '.sub'), name ?? ''); readOff = now + 3.2; },
    hitRead(ev, la, dist, seconds = 6) {
      show(rp, false); show(rh, true); text(rdd[0], `${Math.round(ev)} mph`);
      if (la != null) text(rdd[1], `${Math.round(la)}\u00b0`);
      rdist.forEach((n) => show(n, dist != null)); if (dist != null) text(rdd[2], `${Math.round(dist)} ft`);
      readOff = now + seconds;
    },
    /** e: contact or call event with timing, timingMs and aim. Says what was wrong, timing first, then aim. */
    timing(e, kind) {
      const ms = e.timingMs ?? 0, far = Math.abs(ms) > 70, a = e.aim;
      const best = kind === 'contact' && (e.quality ?? 0) > 0.8 && Math.abs(ms) <= 20;
      const label = best ? 'Perfect' : e.timing === 'good' ? (Math.abs(ms) <= 12 ? 'Right on time' : 'Good timing') : `${far ? 'Way too' : 'Too'} ${e.timing}`;
      let why = '';
      if (a) {
        const inches = (v) => `${Math.max(1, Math.round(Math.abs(v) * 12))} in`;
        why = a.off < 0.5 ? 'Aim was on the ball' : best ? 'Squared up' : Math.abs(a.dy) >= Math.abs(a.dx) ? `Aimed ${inches(a.dy)} too ${a.dy > 0 ? 'low' : 'high'}` : `Aimed ${inches(a.dx)} too far ${a.dx > 0 ? 'left' : 'right'}`;
      }
      if (!a && kind === 'miss') why = 'The ball was already past';
      const blame = !best && a && a.off > 1 && e.timing === 'good'; // timing was fine, so lead with the aim
      text(tw, blame ? why : label); text(tms, blame ? '' : `${Math.abs(Math.round(ms))} ms`); text(twhy, blame ? label : why);
      time.className = `nd-time nd-panel ${best ? 'best' : blame ? 'aim' : e.timing}`; void time.offsetWidth; cls(time, 'pop', true);
      tpt.style.left = `${50 + clamp(ms / 145, -1, 1) * 48}%`; timeOff = now + (best ? 1.8 : 2.4);
    },
    callout(title, detail, style, colour, seconds = 1.6) {
      text(ct, title); text(cd, detail ?? ''); show(cd, !!detail);
      cls(call, 'big', style === 'big'); cls(call, 'hr', style === 'hr'); if (colour) cssVar(call, '--c', colour);
      cls(call, 'on', false); void call.offsetWidth; cls(call, 'on', true); callOff = now + seconds;
    },
    clearRead() { readOff = 0; },
    clearSwing() { readOff = timeOff = 0; },
    clearCallout() { callOff = 0; },
    notePitch(role) { if (role === 'bat') storage.set('hintBat', ++seenBat); else storage.set('hintPit', ++seenPit); },
    /** queued: the meter was asked for but players are still getting set */
    update(s, clock, meterValue, queued) {
      now = clock;
      const a = s.teams.away, h = s.teams.home;
      for (const k in tm) { const t = s.teams[k], r = tm[k]; cssVar(r.r, '--c', t.primary); text(r.abbr, t.abbr); if (r.n !== t.runs) { r.n = t.runs; text(r.runs, String(t.runs)); } text(r.me, k === 'away' ? 'You' : ''); }
      const ik = s.half === 'top' ? s.inning : -s.inning;
      if (inningKey !== ik) { inningKey = ik; text(inn, `${s.half === 'top' ? '\u25b2 Top' : '\u25bc Bot'} ${s.inning}`); }
      for (let i = 0; i < 3; i++) { const on = !!s.bases[i]; if (bases[i]._o !== on) { bases[i]._o = on; bases[i].setAttribute('fill', on ? '#ffd451' : 'transparent'); bases[i].setAttribute('stroke', on ? '#ffd451' : '#8fa0bb'); } }
      for (let i = 0; i < 3; i++) cls(dots[0][i], 'on', i < s.balls);
      for (let i = 0; i < 2; i++) { cls(dots[1][i], 'on', i < s.strikes); cls(dots[2][i], 'on', i < s.outs); }

      const off = s.phase === 'inPlay' || s.phase === 'halfBreak' || s.phase === 'gameOver'; // clear the frame while the ball is live
      player(B, s.batter, s.half === 'top' ? a : h, off); player(P, s.pitcher, s.half === 'top' ? h : a, off);
      if (s.batter) {
        text(B.h, s.batter.hand === 'L' ? 'Bats left' : 'Bats right'); text(order, s.batter.pos ?? '');
        if (today._d !== s.batter.today) { today._d = s.batter.today; text(today, `Today ${s.batter.today ?? '0-0'}`); }
      }
      if (s.pitcher) {
        text(P.h, s.pitcher.hand === 'L' ? 'Throws left' : 'Throws right');
        if (pc._n !== s.pitcher.pitchCount) { pc._n = s.pitcher.pitchCount; text(pc, `${pc._n} ${pc._n === 1 ? 'pitch' : 'pitches'}`); }
        scaleX(fatBar, 1 - clamp(s.pitcher.fatigue, 0, 1)); cls(fat, 'low', s.pitcher.fatigue > 0.65);
      }

      const pre = s.phase === 'prePitch', live = pre || s.phase === 'windup' || s.phase === 'pitch', user = s.userRole;
      const pitching = user === 'pitch' && live;
      show(cons, pitching);
      if (pitching) {
        for (const b of btns) { cls(b, 'on', b._id === s.pitchSel.type); if (b.disabled === pre) b.disabled = !pre; const k = Math.round((s.reads?.[b._id] ?? 0) * 10) / 10; if (b._k !== k) { b._k = k; b._rd.style.setProperty('--k', Math.min(1, k * 1.45)); cls(b._rd, 'hot', k >= 0.6); } }
        const m = s.meter;
        if (win._l !== m.target || win._w !== m.window) { win._l = m.target; win._w = m.window; win.style.left = `${(m.target - m.window) * 100}%`; win.style.width = `${m.window * 200}%`; tgt.style.left = `${m.target * 100}%`; }
        slide(pin, meterValue); scaleX(fill, meterValue);
        text(cap, m.active ? (touch ? 'Press Stop in the band' : 'Click in the band') : !pre ? 'Delivered' : queued ? 'Getting set' : touch ? 'Aim, then press Throw' : 'Click or Space to start');
      }
      // the open side of the plate: away from the hitter, and clear of the ball and the circle
      if (now >= timeOff && now >= readOff && s.batter) cls(hud, 'lefty', s.batter.hand === 'L');
      const wantTime = now < timeOff; show(time, wantTime);
      const teach = !wantTime && ((user === 'bat' && live && (seenBat < 8 || s.lesson)) || (user === 'pitch' && pre && seenPit < 2));
      if (teach) setHint(s.lesson ? (s.lesson.aiming ? 'rookie' : 'lesson') : s.derby && (seenBat % 2 === 0 || s.difficulty !== 'rookie') ? 'derby' : user === 'bat' ? (s.difficulty === 'rookie' && (s.derby || seenBat % 2 === 0) ? 'rookie' : 'bat') : 'pit');
      show(hint, teach);
      cls(read, 'on', now < readOff); cls(call, 'on', now < callOff);
      show(skip, s.phase === 'result' && s.phaseT > 0.7 && !wantTime);
    },
  };
}
