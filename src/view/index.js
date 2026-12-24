// View entry point: owns the renderer, wires the pieces together and turns game events into feedback.
import * as THREE from 'three';
import { CSS } from './style.js';
import { cls, el } from './dom.js';
import { clamp, lerp, storage, smooth } from './util.js';
import { createField } from './field.js';
import { createStadium } from './stadium.js';
import { createPlayers } from './players.js';
import { createBall } from './ball.js';
import { createZone } from './zone.js';
import { createCamera } from './camera.js';
import { createFx } from './fx.js';
import { createAudio } from './audio.js';
import { createHud } from './hud.js';
import { createPanels } from './panels.js';
import { createInput } from './input.js';
import { createLighting } from './lighting.js';
import { createQuality } from './quality.js';
import { LOADING_CSS, createLoading } from './loading.js';
import { TOUCH_CSS, createTouch } from './touch.js';
import { REPLAY_CSS, createReplay } from './replay.js';
import { DERBY_CSS, createDerbyHud } from './derby.js';
import { createHeat } from './heat.js';
import { MOMENTS_CSS, createMoments } from './moments.js';
import { LESSON_CSS, createLessonHud, needsLesson } from './lesson.js';
import { REPORT_CSS, createReport } from './report.js';

const STEP = 1 / 120, CUT = 0.16, REPLAY_AT = 2.3;
const DEFAULT_PITCHES = [['fastball', 'Fastball'], ['curveball', 'Curveball'], ['slider', 'Slider'], ['changeup', 'Changeup']].map(([id, name], i) => ({ id, name, key: String(i + 1) }));
const SWING_COLOUR = { early: '#5fb4ff', late: '#ff8a3d', good: '#ffe28a', aim: '#f58ad0' };
const MINOR = /^(ball|foul|foul ball|called strike|swinging strike|strike)$/i;

export function createView(container, { constants }) {
  const pitchTypes = constants.PITCH_TYPES ?? DEFAULT_PITCHES;
  const nameOf = (id) => pitchTypes.find((p) => p.id === id)?.name ?? '';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  document.head.appendChild(document.createElement('style')).textContent = CSS + TOUCH_CSS + REPLAY_CSS + DERBY_CSS + REPORT_CSS + LOADING_CSS + MOMENTS_CSS + LESSON_CSS;
  const canvas = el('<canvas class="nd-canvas" aria-label="Baseball field"></canvas>', container);
  const veil = el('<div class="nd-veil"></div>', container);
  const ui = el('<div class="nd"></div>', container);

  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch (err) {
    ui.appendChild(el('<div class="nd-shade"><div class="nd-box"><h2>3D graphics are unavailable</h2><p class="sub">Turn on hardware acceleration in your browser settings, then reload this page.</p></div></div>'));
    throw err;
  }
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#050912');
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.22;
  scene.fog = new THREE.FogExp2('#1d2942', 0.00062); // night air over a lit park

  const cam = createCamera(reduced);
  const audio = createAudio();
  const park = {}, quality = createQuality(renderer, park, cam.camera);
  let lighting, field, stadium, players, ball, zone, heat, fx, replay; // built a slice at a time by raise(), behind the title

  let game = null, menuCb = null, paused = false, steps = 0, clock = 0, uiClock = 0, lastPhase = '', lastRole = '', prevMeter = 0, playing = false, hurry = false; // hurry: the user pressed on, so the rest of this play runs fast
  let slowT = 0, slowDur = 1, slowTo = 1, overT = 0, hit = null, lastPitch = null, inGlove = false, homer = false, queued = false, cutT = 0, cutTo = 'home', veilShown = 0;
  /** How exciting a ball in the air is: deep, well up and still falling towards the wall. 0..1. */
  let carry = 0;
  function followBall(s) {
    const up = s.phase === 'inPlay' && s.landing && s.ball.visible && s.ball.y > 8;
    if (up) {
      const deep = smooth(210, 360, Math.hypot(s.landing.x, s.landing.z)), gone = clamp(Math.hypot(s.ball.x, s.ball.z) / Math.max(1, Math.hypot(s.landing.x, s.landing.z)), 0, 1);
      carry = deep * (0.3 + 0.7 * gone); audio.rise(carry);
    } else { audio.rise(0); if (s.phase !== 'inPlay') carry = 0; }
    audio.hush(s.phase === 'windup' && (s.strikes === 2 || s.balls === 3) ? 0.55 : 1);
  }
  let toGame = false, heldPause = null, intro = false, swingTint = 'good', told = false, struck = false; // told: this miss has been explained. struck: bat and ball met this frame
  const nearest = { x: 0, z: 0 };

  const view = {
    timeScale: 1, onRematch: null, onPause: null,
    attach, render, beforeStep, onEvents, showMenu, setPaused,
    /** diagnostics for development */
    debug: { renderer, scene, cam, quality, audio, get players() { return players; }, get ball() { return ball; }, get ready() { return loading.done; } },
  };

  const skip = () => { if (replay?.active) replay.stop(); else game?.input.skip(); };
  const mute = () => { hud.setMuted(audio.toggleMute()); panels.sync(); };
  const hud = createHud(ui, {
    pitchTypes, onPitch: (id) => { audio.unlock(); game?.input.selectPitch(id); audio.ui(); }, onPause: () => view.onPause?.(), onMute: mute,
  });
  hud.setMuted(audio.muted);
  const derbyHud = createDerbyHud(ui), moments = createMoments(ui, { list: constants.MOMENTS ?? [], click: (k) => audio.ui(k) });
  const lessonHud = createLessonHud(ui, { onLeave: () => { audio.ui('ok'); endLesson(); } });
  const report = createReport(nameOf);
  const panels = createPanels(ui, { audio, onQuality: (q) => quality.set(q), onSound: mute, getSettings: () => ({ quality: quality.mode, muted: audio.muted }) });
  const input = createInput(canvas, {
    camera: cam, audio, pitchTypes, onTouch: () => touch.enable(), onHurry: () => { hurry = true; }, onMute: mute, onSkip: skip, onMeter: () => { queued = true; },
    onPause: () => { if (game && game.state.phase !== 'gameOver') view.onPause?.(); },
  });

  const touch = createTouch(ui, { onPress: (kind, stamp) => input.press(kind, stamp), onEnable: () => { hud.setTouch(); panels.setTouch(); } });
  if (window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(any-pointer: fine)').matches) touch.enable();
  function resize() {
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
    cam.resize(w / h); quality.resize(w, h); fx?.resize(h * quality.ratio);
    ui.style.fontSize = `${clamp(Math.min(w / 1280, h / 720) * 14, 11, 26).toFixed(2)}px`;
    cls(ui, 'tall', w / h < 0.8); cls(ui, 'flat', w > h && h < 520);
    input.refresh();
  }
  resize();
  new ResizeObserver(resize).observe(container);

  /** Builds everything in the 3D scene, yielding the share done so each slice fits in a frame or so. */
  function* raise() {
    lighting = park.lighting = createLighting(renderer, scene); yield 0.05;
    field = park.field = createField(scene, constants.fenceDistance, constants.BASES); yield 0.12;
    stadium = park.stadium = createStadium(renderer, scene, constants); yield 0.22;
    players = createPlayers(scene); ball = createBall(scene, constants.fenceDistance); zone = createZone(scene, constants.ZONE); fx = createFx(scene, reduced);
    replay = createReplay(ui, { players, ball, cam, fx, audio, hud, onParty: () => stadium.cheer(1) }); heat = createHeat(scene, constants.ZONE); yield 0.3;
    park.players = players; quality.init(); resize();
    // graphics drivers can compile shaders on the side, so start them now and carry on with the bodies meanwhile
    let compiled = !renderer.getContext().getExtension('KHR_parallel_shader_compile');
    if (compiled) renderer.compile(scene, cam.camera); else { const ok = () => { compiled = true; }; renderer.compileAsync(scene, cam.camera).then(ok, ok); }
    yield 0.38;
    for (const share of players.prepare()) yield 0.38 + share * 0.4;
    stadium.populate(); yield 0.86;
    const maps = []; scene.traverse((o) => { const t = o.material?.map; if (t) maps.push(t); });
    for (const t of new Set(maps)) { renderer.initTexture(t); yield 0.9; }
    for (let i = 0; i < 240 && !compiled; i++) yield -0.94; // negative: nothing to do but wait for the next frame
    draw(); yield 1; // the first picture is the slowest, so take it while the cover is still up
  }
  const loading = createLoading(ui, raise, () => { if (game) begin(); else stadium.drawBoard(null); });

  function resetVisuals() {
    if (!loading.done) return;
    derbyHud.close(); derbyHud.update(null); moments.close(); moments.update(null); lessonHud.update(null); replay.reset(); players.clear(); ball.reset(); fx.reset(); zone.clearCall(); hud.reset(); panels.closeAll();
    view.timeScale = 1; slowT = 0; overT = 0; steps = 0; clock = 0; lastPhase = lastRole = ''; paused = false;
    hit = lastPitch = null; prevMeter = 0; inGlove = homer = queued = struck = false; cutT = 0;
    audio.duck(false);
  }
  const timingKey = () => 'lag.' + (touch.on ? 'touch' : 'mouse'); // a finger and a mouse are late by different amounts
  function attach(g) {
    resetVisuals();
    game = g; report.reset(); intro = !!g.state.moment; g.timing.load(storage.get(timingKey(), '').split(','));
    if (loading.done) begin(); else { panels.closeAll(); loading.solo(true); } // pressed play early: start as soon as the park is up
  }
  /** Over or skipped: on to the game that was asked for, or back to the title when it was opened from How to play. */
  function endLesson() {
    if (!game?.state.lesson) return;
    if (toGame) { storage.set('lesson', 1); menuCb({ difficulty: 'rookie' }); } else showMenu();
  }
  function begin() {
    input.attach(game);
    hud.root.hidden = false;
    cam.home(true);
    audio.bed(0.5);
    stadium.drawBoard(game.state);
    if (heldPause) { const cb = heldPause; setPaused(true, cb); } // looked away while the park was going up
  }
  function showMenu(cb) {
    menuCb = cb ?? menuCb;
    if (game?.state.lesson) storage.set('lesson', 1); // leaving it counts as seen, so it never nags
    resetVisuals();
    game = null; playing = false; veil.style.opacity = veilShown = 0; input.attach(null); input.setEnabled(false);
    touch.update(null, false); hud.root.hidden = true; cls(canvas, 'bat', false); cls(canvas, 'aim', false);
    cam.menu(); audio.bed(0.22); stadium?.drawBoard(null);
    panels.title((o) => (o.mode === 'moments' ? pickMoment(o.difficulty) : play(o)));
  }
  function play(o) {
    toGame = !o.mode && o.difficulty === 'rookie' && needsLesson(storage.get);
    menuCb(toGame ? { ...o, mode: 'lesson' } : o);
  }
  function pickMoment(difficulty) {
    panels.closeAll();
    moments.choose(difficulty, (id) => menuCb({ difficulty, mode: 'moment', moment: id }), () => showMenu());
  }
  function setPaused(on, cb) {
    heldPause = on && game && !loading.done ? cb : null;
    if (on && (!game || !loading.done || game.state.phase === 'gameOver')) return; // nothing to pause behind the title or the final score
    paused = on; audio.duck(on); panels.pause(on, cb, game?.state);
  }
  function beforeStep() {
    if (!game || !loading.done) return;
    const s = game.state;
    steps++; prevMeter = s.meter.value;
    replay.record(s);
    players.beforeStep(s.actors); ball.beforeStep(s.ball);
  }

  // ---- slow motion: hold at `to` for `hold` real seconds, then ease back to 1
  function slow(to, hold, ease) { if (reduced) return; slowTo = to; slowT = hold + ease; slowDur = ease; }
  function updateTime(dt) {
    const phase = game?.state.phase;
    if (slowT > 0 && !paused) slowT = Math.max(0, slowT - dt);
    if (phase !== 'inPlay' && phase !== 'result') slowT = 0;
    view.timeScale = slowT <= 0 ? 1 : slowT >= slowDur ? slowTo : lerp(1, slowTo, slowT / slowDur);
    if (phase !== 'inPlay') hurry = false; else if (hurry && slowT <= 0) view.timeScale = 2.6;
    if (replay.active) view.timeScale = 0;
  }

  // ---- events
  function onEvents(events) {
    if (!game || !loading.done || !events.length) return;
    const s = game.state, userBats = s.userRole === 'bat', b = s.ball;
    for (let i = 0; i < events.length; i++) {
      const e = events[i];
      report.note(e, s, userBats);
      if (e.type === 'swing' && userBats) storage.set(timingKey(), game.timing.save().join(','));
      switch (e.type) {
        case 'pitchReleased': lastPitch = e; hit = null; inGlove = homer = told = false; ball.heat(0); audio.release(); if (!s.lesson) touch.notePitch(); zone.clearCall(); break;
        case 'swing':
          audio.whoosh(); players.jam = 0; swingTint = s.swing ? (Math.abs(s.swing.err) <= 0.03 ? 'good' : s.swing.err < 0 ? 'early' : 'late') : 'good'; break;
        case 'lateSwing': audio.whoosh(); audio.miss(); hud.timing(e, 'miss'); break;
        case 'whiff': if (userBats) { audio.miss(); hud.timing(e, 'miss'); told = true; } break; // say why as the bat goes by, not when the umpire calls it
        case 'contact':
          hit = e; struck = true; ball.onContact();
          if (e.quality < 0.3) { audio.clunk(1 - e.quality); players.jam = 1 - e.quality * 2; } else audio.crack(e.quality);
          if (e.quality < 0.12) audio.tick();
          fx.contact(b.x, b.y, b.z, e.quality); hud.hitRead(e.exitVelo, e.launchAngle, null);
          if (userBats && e.timing) hud.timing(e, 'contact');
          { // impact scales with how well it was struck: freeze, ring, sparks, camera kick, hot trail
            const onTime = clamp((62 - Math.abs(e.timingMs ?? 0)) / 32, 0, 1), k = clamp((e.quality - 0.45) / 0.45, 0, 1) * onTime;
            ball.heat(k > 0.35 ? k : 0);
            const off = userBats && (e.timing !== 'good' ? e.timing : e.quality < 0.45 && e.aim?.off > 1 ? 'aim' : ''); // the ring says what was wrong in the colour of the card and the bat's trail; gold is only for on time
            if (off) { fx.impact(b.x, b.y, b.z, Math.max(k, 0.12), true, off === 'early' ? '#a6dcff' : SWING_COLOUR[off]); if (!k) slow(0.08, 0.05, 0.08); }
            if (k > 0) { if (!off) fx.impact(b.x, b.y, b.z, k); slow(0.02, 0.03 + k * 0.1, 0.08 + k * 0.14); cam.contact(0.08 + k * 0.34, k * 5); }
            if (k > 0.35) { audio.barrel(k); audio.cheer(0.3 + 0.45 * k, 2.4); stadium.cheer(0.4 + 0.3 * k); }
          }
          break;
        case 'catch': audio.glove(s.phase === 'inPlay' ? 0.55 : clamp(0.6 + ((lastPitch?.mph ?? 88) - 78) * 0.035, 0.6, 1.25)); if (s.phase !== 'inPlay') inGlove = true; break;
        case 'throw': audio.release(); break;
        case 'bounce': audio.bounce(0.6); ball.onGround(); if (Math.hypot(b.x, b.z) < 400) fx.puff(b.x, b.z, 0.9); break;
        case 'wall': audio.thud(); fx.puff(b.x * 0.99, b.z * 0.99, 1.2); audio.cheer(0.5, 2); break;
        case 'call':
          if (!hit) {
            zone.showCall(e.call, e.x, e.y);
            if (lastPitch) hud.pitchRead(lastPitch.mph, nameOf(lastPitch.pitchType) + (lastPitch.setup >= 0.62 ? ', well set up' : ''));
            if (userBats && e.timing && !told) hud.timing(e, 'miss');
          }
          if (e.call === 'strike') audio.cheer(0.12, 0.8);
          break;
        case 'homeRun': {
          const t = s.half === 'top' ? s.teams.away : s.teams.home;
          homer = true; if (userBats && hit && !s.derby && !s.lesson) replay.homer(hit, e.distance);
          hud.callout('Home run', e.distance ? `${Math.round(e.distance)} feet` : '', 'hr', t.primary, 6);
          if (hit) hud.hitRead(hit.exitVelo, hit.launchAngle, e.distance);
          slow(0.45, 0.9, 0.7); audio.cheer(1, 5); stadium.cheer(1); audio.sting('homer'); fx.fireworks(t.primary);
          break;
        }
        case 'hitResult': if (hit) hud.hitRead(e.exitVelo ?? hit.exitVelo, hit.launchAngle, e.distance > 0 ? e.distance : null); break;
        case 'out': if (e.kind !== 'strikeout') { audio.cheer(0.32, 1.4); if (userBats) audio.groan(0.18 + 0.4 * carry); } break;
        case 'strikeout': audio.cheer(0.45, 1.8); if (!userBats) { audio.sting('strikeout'); stadium.cheer(0.45); } break;
        case 'walk': audio.groan(0.15); break;
        case 'run': audio.cheer(0.7, 2.6); stadium.cheer(0.75); audio.sting('score'); break;
        case 'inningChange': audio.sting('side'); break;
        case 'gameOver': if (s.lesson) { audio.ui('ok'); break; } audio.sting('final'); audio.cheer(0.9, 5); stadium.cheer(1); break;
      }
    }
  }

  function enterPhase(s) {
    const ph = s.phase;
    if (ph === 'result' && s.lastResult) {
      const { text, detail } = s.lastResult, team = s.half === 'top' ? s.teams.away : s.teams.home;
      if (!homer) { const minor = MINOR.test(text); hud.callout(text, minor ? '' : detail, minor ? '' : 'big', team.primary, minor ? 1.1 : 2.1); }
    } else if (ph !== 'result' && ph !== 'inPlay') hud.clearCallout();
    if (ph === 'gameOver' && s.lesson) { const n = s.lesson.marks.filter((m) => m === 'good').length; hud.clearSwing(); hud.callout('Ready to play', n ? `${n} of ${s.lesson.limit} right on time` : 'The ring stays on for every Rookie pitch', 'big', s.teams.away.primary, 2.4); }
    else if (ph === 'gameOver' && !s.derby && !s.moment) { const won = s.winner === 'away'; hud.callout(won ? 'You win' : s.half === 'bottom' && s.outs < 3 ? 'Walk-off' : 'You lose', `${s.teams.away.abbr} ${s.teams.away.runs}, ${s.teams.home.abbr} ${s.teams.home.runs}`, 'big', (won ? s.teams.away : s.teams.home).primary, 2); }
    if (ph === 'halfBreak') { zone.clearCall(); hud.clearSwing(); } // the last swing must not hang over the mound
    if (ph === 'halfBreak') panels.inningBreak(s, skip); else if (panels.hasBreak) panels.inningBreak(null);
    if (ph === 'result' && (homer || /^(Double|Triple)$/.test(s.lastResult?.text)) && !reduced && !s.derby && !s.lesson) { cutT = CUT * 2; cutTo = 'trot'; }
    if (ph === 'prePitch' || ph === 'halfBreak') { cutTo = 'home'; cutT = cam.mode === 'trot' || (cam.mode === 'play' && (reduced || cam.distanceHome > 90)) ? CUT * 2 : 0; }
    if (ph === 'prePitch') {
      queued = false; if (hit) { hit = null; hud.clearRead(); }
      input.refresh();
      if (intro) { intro = false; hud.callout(s.moment.name, s.moment.ask, 'big', s.teams.away.primary, 2.6); }
      const full = s.balls === 3 && s.strikes === 2, scoring = !!(s.bases[1] || s.bases[2]);
      const close = s.inning >= (s.innings ?? 3) && Math.abs(s.teams.away.runs - s.teams.home.runs) <= 1;
      audio.bed(0.45 + (full ? 0.2 : 0) + (scoring ? 0.16 : 0) + (close ? 0.14 : 0)); // the park gets louder when it matters
      if (full && scoring) audio.sting('rally'); else if (s.strikes === 2 && s.outs === 2 && !s.derby) audio.claps(5); // one strike from the end of the inning
    }
    if (ph === 'result' && !s.lesson) hud.notePitch(s.userRole); // the hint may change only after the pitch it belongs to
    if (ph === 'windup') {
      zone.clearCall();
      if (s.userRole === 'pitch') audio.meter(Math.abs(s.meter.value - s.meter.target) <= s.meter.window);
    }
  }

  /** Defender closest to the ball, or to where it will come down. */
  function findNear(s) {
    if (s.phase !== 'inPlay' || !ball.visible) return null;
    const L = ball.landing, tx = L.active ? L.x : ball.x, tz = L.active ? L.z : ball.z, side = s.half === 'top' ? 'home' : 'away';
    let best = 130 * 130, found = false;
    for (let i = 0; i < s.actors.length; i++) {
      const a = s.actors[i]; if (a.team !== side) continue;
      const d = (a.x - tx) ** 2 + (a.z - tz) ** 2;
      if (d < best) { best = d; nearest.x = a.x; nearest.z = a.z; found = true; }
    }
    return found ? nearest : null;
  }

  function hitterOf(s) {
    for (let i = 0; i < s.actors.length; i++) if (s.actors[i].id === s.batter?.id) return s.actors[i];
    return null;
  }

  /** Shadow maps cover plate to mound while pitching, and the area around the ball once it is hit. */
  function draw() {
    if (replay.showing) replay.aim(lighting); else if (cam.mode === 'home' || !game) lighting.aim(0, -27, 41); else if (cam.mode === 'trot') { const h = hitterOf(game.state); lighting.aim(h?.x ?? 0, h?.z ?? 0, 16); } else lighting.aim(cam.focus.x, cam.focus.z, 62);
    renderer.render(scene, cam.camera);
  }

  function render(alpha, frameDt) {
    if (!loading.done) { view.timeScale = 0; loading.step(); if (loading.done) view.timeScale = 1; return; }
    const dt = paused ? 0 : frameDt;
    uiClock += dt;
    updateTime(frameDt);
    const s = game?.state;
    if (s) {
      alpha = clamp(alpha, 0, 1);
      const t = Math.max(0, (steps + alpha - 1) * STEP), gdt = clamp(t - clock, 0, 0.1);
      clock = Math.max(clock, t);
      input.frame(document.timeline?.currentTime ?? performance.now(), (1 - alpha) * STEP);
      if (s.phase !== lastPhase) { enterPhase(s); lastPhase = s.phase; }
      if (s.userRole !== lastRole) { lastRole = s.userRole; input.refresh(); }
      stadium.drawBoard(s); followBall(s);

      // a home run by the user gets a replay once the hitter has had his trot
      if (homer && !reduced && s.phase === 'result' && s.phaseT > REPLAY_AT && !replay.active && replay.ready && !paused) replay.start(s);
      if (replay.active) {
        if (replay.render(dt, dt)) { cam.home(true); game.input.skip(); }
        veil.style.opacity = veilShown = Math.round(replay.veil * 50) / 50;
        hud.update(s, uiClock, 0, false);
        const on = !paused; touch.update(s, on); if (on !== playing) { playing = on; input.setEnabled(on); }
        fx.update(dt); stadium.update(uiClock, dt, reduced);
        draw();
        return;
      }

      ball.render(s, alpha, cam.camera, gdt, clock, inGlove && cam.mode === 'home' && s.ball.z > 2.5);
      // long trips back to the plate are a quick dissolve instead of a whip pan
      if (cutT > 0) { const was = cutT; cutT = Math.max(0, cutT - dt); if (was > CUT && cutT <= CUT) { if (cutTo === 'trot') cam.trot(); else cam.home(true); } }
      const v = Math.round((1 - Math.abs(cutT / CUT - 1)) * 50) / 50; if (v !== veilShown) { veilShown = v; veil.style.opacity = v; }
      cam.update(dt * Math.max(view.timeScale, 0.06), s, ball, findNear(s), homer, cutT > CUT, cam.mode === 'trot' ? hitterOf(s) : null);
      ball.hold(players.render(s, alpha, gdt, clock, cam.camera, ball), gdt);
      if (struck) { struck = false; const p = ball.meet(players.barrel); if (p) fx.move(p); }
      fx.swing(players.barrel, SWING_COLOUR[swingTint], dt);
      zone.update(s, dt, cam.atPlate); heat.update(s, dt, cam.atPlate);
      hud.update(s, uiClock, s.meter.active ? lerp(prevMeter, s.meter.value, alpha) : s.meter.value, queued && !s.meter.active);

      const nowPlaying = !paused && !panels.blocking && s.phase !== 'gameOver';
      touch.update(s, nowPlaying); derbyHud.update(s); moments.update(s); lessonHud.update(s, toGame);
      if (nowPlaying !== playing) { playing = nowPlaying; input.setEnabled(playing); }
      const live = playing && (s.phase === 'prePitch' || s.phase === 'windup' || s.phase === 'pitch');
      cls(canvas, 'bat', live && s.userRole === 'bat'); cls(canvas, 'aim', live && s.userRole === 'pitch');
      if (s.phase === 'gameOver') { overT += dt; if (s.lesson) { if (overT > 2.2) return endLesson(); } else if (s.derby) { if (overT > 0.9) derbyHud.finish(s, () => view.onRematch?.(), () => showMenu(), (k) => audio.ui(k)); } else if (s.moment) { if (overT > 1.4) moments.finish(s, () => view.onRematch?.(), () => { showMenu(); pickMoment(s.difficulty); }, () => showMenu()); } else if (overT > 2) panels.gameOver(s, () => view.onRematch?.(), () => showMenu(), () => report.html(s)); }
    } else cam.update(frameDt, null, ball, null, false);
    fx.update(dt); stadium.update(uiClock, dt, reduced);
    quality.frame(frameDt, !s || s.phase === 'halfBreak' || s.phase === 'gameOver' ? 2 : s.phase === 'prePitch' || (s.phase === 'result' && !homer) ? 1 : 0);
    if (!s || s.phase === 'halfBreak' || paused) players.warm();
    draw();
  }
  return view;
}
