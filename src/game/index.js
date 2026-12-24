import {
  CATCH_Z, DIFFICULTY, PATH_POINTS, PITCH_TYPES, SWING_CONTACT, CPU_WINDOW, USER_LEAD, USER_SWING_START, WINDUP_RELEASE, clamp, inZone,
} from './constants.js';
import { createTiming } from './timing.js';
import { createRng } from './rng.js';
import { createTeams } from './teams.js';
import { createBoxScore, creditBatter, creditPitcher } from './boxScore.js';
import { addFatigue, createPitch, pitchMph, pitchPosition, pitchScatter } from './pitch.js';
import { PCI_REACH, POWER_PCI, launchVelocity, resolveSwing, timingLabel, timingWindow, userPciRadius } from './batting.js';
import { choosePitch, hitterReads, planSwing, setup } from './cpu.js';
import { hotZones } from './scout.js';
import { applyMoment, judgeMoment, momentById } from './moments.js';
import { createDerby, derbyBatter, derbyLevel, derbyPitch, derbySettled, scoreDerby } from './derby.js';
import { createLesson, lessonBatter, lessonLevel, lessonPitch, scoreLesson } from './lesson.js';
import { DUGOUT, FIELD_SPOTS, boxSpot, createActor, faceToward, leadSpot, moveToward, setAction } from './actors.js';
import { carryBall, createPlay } from './play.js';
import {
  addRuns, applyCall, battingSide, fieldingSide, isWalkOff, nextHalf, resetCount, startHalf, walkBatter, winnerAfterHalf,
} from './rules.js';

export { BASES, ZONE, FENCE_HEIGHT, fenceDistance, PITCH_TYPES } from './constants.js';
export { MOMENTS } from './moments.js';

const CPU_WAIT = 1.15, LATE_ANSWER = 0.35, OPENING_WAIT = 2.5, SETTLE_LIMIT = 4;
const PITCH_IDS = new Set(PITCH_TYPES.map((p) => p.id));
const PITCH_NAME = Object.fromEntries(PITCH_TYPES.map((p) => [p.id, p.name]));

export function createGame({ seed = 1, difficulty = 'veteran', innings = 3, mode = 'game', moment = null } = {}) {
  const timing = createTiming();
  const rng = createRng(seed);
  const base = DIFFICULTY[difficulty] ?? DIFFICULTY.veteran, level = mode === 'derby' ? derbyLevel(base) : mode === 'lesson' ? lessonLevel(base) : base;
  const teams = createTeams();
  const state = {
    phase: 'prePitch', phaseT: 0, userRole: 'bat', inning: 1, half: 'top', balls: 0, strikes: 0, outs: 0,
    teams, bases: [null, null, null], batter: null, pitcher: null,
    pci: { x: 0, y: 2.5, r: level.pci },
    pitchSel: { type: 'fastball', aimX: 0, aimY: 2.5 },
    meter: { active: false, value: 0, target: 0.8, window: level.meterWindow },
    ball: { x: 0, y: 4, z: -60, visible: false },
    pitch: null, guide: null, swing: null, actors: [], lastResult: null, winner: null,
    landing: null, reads: null, heat: null, boxScore: createBoxScore(teams), innings, difficulty, mode,
    derby: mode === 'derby' ? createDerby() : null, moment: null, lesson: mode === 'lesson' ? createLesson() : null,
  };
  const derby = state.derby, lesson = state.lesson, drill = derby || lesson; // drill: one hitter, one pitch at a time, nobody runs
  if (drill) teams.away.nextBatter = lesson ? lessonBatter : derbyBatter;
  const clutch = mode === 'moment' ? momentById(moment) : null, tally = { strikeouts: 0, homers: 0 };
  let events = [];
  const emit = (e) => events.push(e);

  let fielders = {}, batterActor = null, play = null;
  let history = [];        // recent pitches seen by the batting side
  let intent = null;       // pitch being thrown: {type, aimX, aimY, miss}
  let cpuSwing = null, meterT = 0, meterQueued = false;
  let resultTime = 1.5, waitBeforePitch = OPENING_WAIT;
  let ballHolder = null;    // fielder keeping the ball after a play
  let caughtBall = false, tossing = false, tossFrom = null;

  // ---- actors -------------------------------------------------------------
  const runnerActors = () => state.actors.filter((a) => a.role === 'runner' && !a.leaving);

  function fieldTeam(jogIn) {
    const side = fieldingSide(state), team = teams[side];
    fielders = {}; batterActor = null; state.actors.length = 0;
    for (const role in FIELD_SPOTS) {
      const player = role === 'P' ? team.pitcher : team.batters.find((b) => b.pos === role);
      const { x, z } = FIELD_SPOTS[role], k = jogIn ? Math.min(0.5, 40 / Math.hypot(DUGOUT[side].x - x, DUGOUT[side].z - z)) : 0;
      const a = createActor(player, role, side, x + (DUGOUT[side].x - x) * k, z + (DUGOUT[side].z - z) * k);
      fielders[role] = a;
      state.actors.push(a);
    }
  }
  function sendUpBatter() {
    const side = battingSide(state), team = teams[side];
    const player = team.batters[team.nextBatter];
    state.batter = player;
    const box = boxSpot(player.hand), walk = drill ? 0 : 1; // in a drill he never leaves the box
    batterActor = createActor(player, 'batter', side, box.x + Math.sign(box.x) * 7 * walk, box.z + 5 * walk);
    batterActor.base = 0;
    state.actors.push(batterActor);
    state.pci.r = userPciRadius(level, player);
  }
  function followRoute(a, dt, speed = 22) {
    const p = a.route[0];
    if (!p) { setAction(a, 'idle'); a.v = 0; return; }
    setAction(a, 'run');
    const last = a.route.length === 1;
    const there = moveToward(a, p.x, p.z, speed, dt, { soft: last });
    if (there || (!last && Math.hypot(p.x - a.x, p.z - a.z) < 1.5)) a.route.shift();
  }
  /** Between-play movement: fielders return to position, runners take leads, the batter digs in. */
  function moveIdleActors(dt) {
    const live = state.phase === 'windup' || state.phase === 'pitch';
    for (const a of state.actors) {
      if (a.leaving || a.route.length) { followRoute(a, dt); continue; }
      let spot, speed = 20, face = null;
      if (a.role === 'batter') {
        if (a.action === 'swing' && (live || a.actionT < 0.9)) continue;
        spot = boxSpot(a.hand); speed = 9; face = { x: 0, z: -60 };
      } else if (a.role === 'runner') {
        spot = live ? leadSpot(a.base, state.phase === 'pitch' ? 15 : 11) : state.phase === 'prePitch' ? leadSpot(a.base) : PATH_POINTS[a.base];
        speed = live ? 9 : 14; face = live ? fielders.P : PATH_POINTS[0];
      } else {
        if (a.role === 'P' && live) continue;
        if ((a.action === 'throw' || a.action === 'catch' || a.action === 'field') && a.actionT < 0.6) continue;
        spot = FIELD_SPOTS[a.role]; face = a.role === 'C' ? { x: 0, z: -60 } : { x: 0, z: 0 };
      }
      if (moveToward(a, spot.x, spot.z, speed, dt, { soft: true })) {
        faceToward(a, face.x, face.z, dt, 8);
        setAction(a, a.role === 'batter' || live || a.role === 'C' ? 'ready' : 'idle');
      } else setAction(a, a.v > 7 ? 'run' : live ? 'ready' : 'idle');
    }
  }
  const near = (a, p, d) => Math.hypot(a.x - p.x, a.z - p.z) < d;
  const settled = () => state.phaseT > SETTLE_LIMIT || (near(fielders.P, FIELD_SPOTS.P, 0.6) && near(fielders.C, FIELD_SPOTS.C, 1)
    && near(batterActor, boxSpot(batterActor.hand), 0.6)
    && runnerActors().every((a) => !a.route.length && near(a, PATH_POINTS[a.base], 16)));

  // ---- phases -------------------------------------------------------------
  function setPhase(phase) { state.phase = phase; state.phaseT = 0; }

  function beginPrePitch(wait = CPU_WAIT) {
    setPhase('prePitch');
    waitBeforePitch = wait;
    state.lastResult = null; state.pitch = null; state.swing = null; state.ball.visible = false; state.landing = null;
    state.meter.active = false; state.meter.value = 0; meterQueued = false; tossing = false;
    for (let i = state.actors.length - 1; i >= 0; i--) if (state.actors[i].leaving) state.actors.splice(i, 1);
    if (!batterActor || batterActor.role !== 'batter' || batterActor.leaving) sendUpBatter();
    state.userRole = state.half === 'top' ? 'bat' : 'pitch';
    state.reads = state.userRole === 'pitch' ? hitterReads(history) : null;
    state.heat = state.userRole === 'pitch' ? hotZones(state.batter) : null;
    const control = state.pitcher.control;
    state.meter.window = level.meterWindow * (0.7 + control * 0.0045) * (1 - state.pitcher.fatigue * 0.35);
  }
  function beginHalf(jogIn) {
    state.userRole = state.half === 'top' ? 'bat' : 'pitch';
    state.pitcher = teams[fieldingSide(state)].pitcher;
    history = [];
    fieldTeam(jogIn);
    state.batter = teams[battingSide(state)].batters[teams[battingSide(state)].nextBatter];
  }
  function beginWindup(next) {
    intent = next;
    state.meter.active = false;
    setPhase('windup');
    setAction(fielders.P, 'windup', true);
  }
  function showResult(text, detail, seconds) {
    state.lastResult = { text, detail };
    resultTime = seconds;
    setPhase('result');
  }
  function endGame(winner) {
    state.winner = winner;
    setPhase('gameOver');
    emit({ type: 'gameOver', winner });
    for (const a of state.actors) { a.route = []; if (a.team === winner) setAction(a, 'celebrate', true); else setAction(a, 'idle'); }
  }
  function finishResult() {
    if (derby) return derby.outs >= derby.limit ? endGame('away') : beginPrePitch(0.45);
    if (lesson) return lesson.pitch >= lesson.limit ? endGame('away') : beginPrePitch(0.45);
    if (clutch) {
      const end = judgeMoment(clutch, state, tally);
      if (!end) return beginPrePitch();
      state.moment = { ...clutch, won: end === 'won' };
      return endGame(end === 'won' ? 'away' : 'home');
    }
    if (isWalkOff(state, innings)) return endGame('home');
    if (state.outs < 3) return beginPrePitch();
    const winner = winnerAfterHalf(state, innings);
    if (winner) return endGame(winner);
    nextHalf(state);
    beginHalf(true);
    state.lastResult = null; state.pitch = null; state.swing = null; state.ball.visible = false;
    setPhase('halfBreak'); resultTime = 2.4;
    emit({ type: 'inningChange', inning: state.inning, half: state.half });
  }

  // ---- home run derby -----------------------------------------------------
  function derbyResult(kind, distance, text) {
    const { over, longest } = scoreDerby(derby, kind, distance);
    resetCount(state); state.outs = 0; state.pitcher.fatigue = 0;
    emit({ type: 'derby', kind, distance, longest, homers: derby.homers, outs: derby.outs, over });
    showResult(text, kind === 'homer' ? `${distance} feet${longest && derby.homers > 1 ? ', your longest' : ''}` : '', kind === 'homer' ? 1.5 : kind === 'take' ? 0.7 : 1);
  }
  function lessonResult(text, detail = '') {
    const { swing } = state;
    scoreLesson(lesson, swing ? timingLabel(swing.err) : 'take');
    resetCount(state); state.outs = 0; state.pitcher.fatigue = 0;
    showResult(text, detail, 1.5); // long enough to read the timing card
  }
  function finishDrillPlay() {
    const { flight } = play, homer = flight.homeRunIdx >= 0, distance = Math.round(flight.distance);
    ballHolder = null; play = null; caughtBall = false;
    batterActor.leaving = true; batterActor.route = []; // replaced in the box before the next pitch
    state.bases.fill(null); state.landing = null;
    if (lesson) return lessonResult(homer ? 'Home run' : flight.fair ? 'In play' : 'Foul', flight.fair ? `${distance} feet` : '');
    derbyResult(homer ? 'homer' : 'out', distance, homer ? 'Home run' : flight.fair ? `${distance} feet` : 'Foul');
  }

  // ---- pitching -----------------------------------------------------------
  function releasePitch() {
    const pitcher = state.pitcher, user = state.userRole === 'pitch';
    const sigma = intent.exact ? 0 : pitchScatter(pitcher, intent.miss, user ? level.userScatter : level.cpuPitch.scatter);
    const plateX = clamp(intent.aimX + rng.gauss(sigma), -2.3, 2.3);
    const plateY = clamp(intent.aimY + rng.gauss(sigma), 0.3, 5.2);
    const mph = pitchMph(intent.type, pitcher) + rng.gauss(0.8);
    state.pitch = createPitch({ type: intent.type, pitcher, plateX, plateY, mph, flight: intent.flight ?? level.flight });
    addFatigue(pitcher);
    creditPitcher(state.boxScore, fieldingSide(state), { pitches: 1 });
    cpuSwing = user ? planSwing({ state, pitch: state.pitch, history, batter: state.batter, profile: level.cpuBat, rng }) : null;
    caughtBall = lateDone = false; ballHolder = null;
    pitchPosition(state.pitch, 0, state.ball);
    state.ball.visible = true;
    state.guide = null;
    setPhase('pitch');
    emit({ type: 'pitchReleased', mph: state.pitch.mph, pitchType: intent.type, setup: user && history.length ? setup(history, state.pitch) : null });
  }
  const pressAge = (age) => (Number.isFinite(age) ? clamp(age, -0.01, 0.05) : 0);
  let lateDone = false;
  /** A press after the catch changes nothing, but it is still answered with a swing and a time. */
  function lateSwing(kind) {
    const s = state;
    if (s.phase !== 'result' || !s.pitch || s.swing || !caughtBall || lateDone || s.phaseT > LATE_ANSWER) return false;
    lateDone = true;
    if (!batterActor.leaving && batterActor.role === 'batter') setAction(batterActor, 'swing', true);
    emit({ type: 'lateSwing', kind, timing: 'late', timingMs: Math.round((s.pitch.t + s.phaseT + USER_LEAD - timing.offset - s.pitch.duration) * 1000) });
    return true;
  }
  /** age: seconds between the last simulated moment and the real press. */
  function startSwing(kind, age = 0) {
    const { pitch, pci } = state, user = state.userRole === 'bat', from = user ? USER_SWING_START : 0;
    const err = pitch.t + age + (user ? USER_LEAD - timing.offset : SWING_CONTACT) - pitch.duration;
    if (user && !lesson) timing.learn(err); // practice pitches are slowed, so they say nothing about real timing
    const dx = user ? pitch.plateX - pci.x : cpuSwing.dx, dy = user ? pitch.plateY - pci.y : cpuSwing.dy;
    // Aim is locked at the press. aimX/aimY is where the barrel goes: onto the ball whenever the circle reaches it.
    const reach = pci.r * (kind === 'power' ? POWER_PCI : 1) * PCI_REACH;
    const reached = !user || Math.hypot(dx, dy) * (1 - level.assist) <= reach;
    state.swing = {
      type: kind, t: from - age, pressedAt: pitch.t + age, done: false, err, dx, dy,
      aimX: pci.x, aimY: pci.y, aimZ: 0,
    };
    if (reached) { // early meets the ball out in front, late deep over the plate
      const at = pitchPosition(pitch, pitch.duration + clamp(err, -0.06, 0.03), {});
      Object.assign(state.swing, { aimX: at.x, aimY: at.y, aimZ: at.z });
    }
    setAction(batterActor, 'swing', true);
    batterActor.actionT = Math.max(0, from - age);
    emit({ type: 'swing', kind });
  }
  /** Ball minus circle centre in feet, and how far off that is as a share of the circle. */
  function aimInfo({ dx, dy, type }) {
    return { dx, dy, off: Math.hypot(dx, dy) / (state.pci.r * (type === 'power' ? POWER_PCI : 1)) };
  }
  function resolveContact() {
    const { swing, pitch, batter } = state;
    swing.done = true;
    const user = state.userRole === 'bat', miss = 1 - level.assist;
    const { err } = swing;
    const missed = { type: 'whiff', timing: timingLabel(err), timingMs: Math.round(err * 1000), aim: aimInfo(swing) };
    if (caughtBall) return emit(missed);
    const contact = resolveSwing({
      err, dx: user ? swing.dx * miss : swing.dx, dy: user ? swing.dy * miss : swing.dy,
      radius: user ? state.pci.r : 0.38 + batter.contact * 0.0014,
      window: timingWindow(user ? level.window : CPU_WINDOW, batter),
      kind: swing.type, batter, ballX: pitch.plateX, ballY: pitch.plateY, rng,
    });
    if (!contact.hit) return emit(missed);
    emit({
      type: 'contact', exitVelo: Math.round(contact.exitVelo), launchAngle: Math.round(contact.launch), quality: contact.quality,
      timing: timingLabel(err), timingMs: Math.round(err * 1000), aim: aimInfo(swing),
    });
    play = createPlay({
      state, rng, emit, fielders, batterActor, runnerActors: runnerActors(), innings, contact,
      velocity: launchVelocity(contact), ambient: followRoute,
    });
    setPhase('inPlay');
  }
  function callPitch(call) {
    const { pitch, swing, batter } = state;
    const err = swing ? swing.err : null;
    emit({
      type: 'call', call, x: pitch.plateX, y: pitch.plateY,
      timing: swing ? timingLabel(err) : null, timingMs: swing ? Math.round(err * 1000) : 0, aim: swing ? aimInfo(swing) : null,
    });
    if (lesson) return lessonResult(swing ? 'Swing and a miss' : 'No swing', swing ? '' : 'Swing as the ring closes');
    if (derby) return derbyResult(swing ? 'out' : 'take', 0, swing ? 'Swing and a miss' : 'Taken');
    history.push({ type: pitch.type, x: pitch.plateX, y: pitch.plateY, mph: pitch.mph });
    const detail = `${Math.round(pitch.mph)} mph ${PITCH_NAME[pitch.type].toLowerCase()}`;
    const ended = applyCall(state, call);
    const bat = battingSide(state), field = fieldingSide(state);
    if (ended === 'strikeout') {
      state.outs++;
      creditBatter(state.boxScore, bat, batter, { ab: 1, k: 1 });
      creditPitcher(state.boxScore, field, { k: 1, outs: 1 });
      tally.strikeouts++;
      emit({ type: 'strikeout', looking: !swing });
      emit({ type: 'out', kind: 'strikeout' });
      batterActor.leaving = true; batterActor.route = [DUGOUT[bat]];
      endPlateAppearance();
      return showResult(swing ? 'Struck out swinging' : 'Struck out looking', detail, 1.7);
    }
    if (ended === 'walk') {
      const moves = walkBatter(state.bases, batter);
      const actorOf = Object.fromEntries([batterActor, ...runnerActors()].map((a) => [a.id, a]));
      const forcedIn = moves.filter((m) => m.to === 4);
      for (const m of moves) {
        const a = actorOf[m.player.id];
        a.role = 'runner'; a.base = m.to % 4; a.route = [PATH_POINTS[m.to]];
        if (m.to === 4) { a.leaving = true; a.route.push(DUGOUT[bat]); }
      }
      creditBatter(state.boxScore, bat, batter, { bb: 1, rbi: forcedIn.length });
      creditPitcher(state.boxScore, field, { bb: 1, r: forcedIn.length });
      emit({ type: 'walk' });
      if (forcedIn.length) {
        addRuns(state, 1);
        creditBatter(state.boxScore, bat, forcedIn[0].player, { r: 1 });
        emit({ type: 'run', team: bat, count: 1 });
      }
      endPlateAppearance();
      return showResult('Walk', forcedIn.length ? 'Run forced in' : detail, 1.7);
    }
    showResult(call === 'ball' ? 'Ball' : call === 'foul' ? 'Foul' : swing ? 'Swinging strike' : 'Called strike', detail, call === 'foul' ? 1 : 1.2);
  }
  function endPlateAppearance() {
    const team = teams[battingSide(state)];
    team.nextBatter = (team.nextBatter + 1) % team.batters.length;
    resetCount(state);
    history = history.slice(-2); // the next hitter saw only the tail of the sequence
  }
  function finishPlay(res) {
    ballHolder = play.holder;
    play = null;
    if (res.kind === 'foul') {
      batterActor.v = 0;
      return callPitch('foul');
    }
    const bat = battingSide(state), field = fieldingSide(state), hit = res.kind === 'hit';
    const p = state.pitch, box = state.boxScore;
    history.push({ type: p.type, x: p.plateX, y: p.plateY, mph: p.mph });
    creditBatter(box, bat, state.batter, { ab: res.sacFly ? 0 : 1, h: hit ? 1 : 0, hr: res.bases === 4 ? 1 : 0, rbi: res.rbi });
    for (const s of res.scorers) creditBatter(box, bat, s, { r: 1 });
    creditPitcher(box, field, { h: hit ? 1 : 0, r: res.runs, outs: res.outs });
    if (hit) teams[bat].hits++;
    if (res.bases === 4) tally.homers++;
    if (res.kind === 'error') teams[field].errors++;
    emit({ type: 'hitResult', text: res.text, distance: res.distance, exitVelo: res.exitVelo, kind: res.kind, runs: res.runs });
    endPlateAppearance();
    if (res.bases === 4) setAction(batterActor, 'run');
    showResult(res.text, res.detail, res.bases === 4 ? 3 : 1.7);
  }

  // ---- per-phase stepping -------------------------------------------------
  function stepPrePitch(dt) {
    moveIdleActors(dt);
    if (state.userRole === 'bat') {
      if (state.phaseT >= waitBeforePitch && settled()) {
        beginWindup(lesson ? lessonPitch(lesson) : derby ? derbyPitch({ difficulty, rng }) : { ...choosePitch({ state, pitcher: state.pitcher, batter: state.batter, profile: level.cpuPitch, rng, last: history[history.length - 1] }), miss: 0 });
      }
      return;
    }
    const m = state.meter;
    if (meterQueued && settled()) { meterQueued = false; m.active = true; m.value = 0; meterT = 0; }
    else if (m.active) {
      meterT += dt / level.meterTime;
      m.value = meterT <= 1 ? meterT : Math.max(0, 2 - meterT);
      if (meterT >= 2) stopMeter();
    }
  }
  function stopMeter(age = 0) {
    const m = state.meter, s = state.pitchSel;
    meterT = Math.max(0, meterT + age / level.meterTime); m.value = meterT <= 1 ? meterT : Math.max(0, 2 - meterT);
    const miss = Math.max(0, Math.abs(m.value - m.target) - m.window) / 0.4;
    beginWindup({ type: s.type, aimX: s.aimX, aimY: s.aimY, miss });
  }
  /** Learning aid: where the pitch will cross, with k reaching 1 at the ideal moment to press. */
  function updateGuide() {
    const { pitch } = state, full = level.guide === 'full', from = pitch.duration * (full ? 0.3 : 0.55);
    if (pitch.t < from) return;
    if (lesson && !lesson.aiming) { state.pci.x += (pitch.plateX - state.pci.x) * 0.1; state.pci.y += (pitch.plateY - state.pci.y) * 0.1; }
    state.guide = { x: pitch.plateX, y: pitch.plateY, timing: full, k: clamp((pitch.t - from) / (pitch.duration - USER_LEAD - from), 0, 1) };
  }
  function stepPitch(dt) {
    const { pitch, swing, ball } = state;
    pitch.t += dt;
    if (!caughtBall) pitchPosition(pitch, pitch.t, ball);
    if (level.guide && state.userRole === 'bat') updateGuide();
    if (swing) swing.t += dt;
    else if (cpuSwing && pitch.t >= pitch.duration + cpuSwing.err - SWING_CONTACT) startSwing(cpuSwing.kind);
    if (fielders.P.actionT > 1.7) setAction(fielders.P, 'ready');
    moveIdleActors(dt);
    if (!caughtBall && ball.z >= CATCH_Z) {
      caughtBall = true;
      setAction(fielders.C, 'catch', true);
      emit({ type: 'catch' });
    }
    // A late swing meets the ball just before the glove, so late has the same forgiveness as early.
    const lateReach = ball.z >= CATCH_Z - 1 && (state.userRole === 'bat' || state.swing?.t >= SWING_CONTACT - 0.03);
    if (state.swing && !state.swing.done && (state.swing.t >= SWING_CONTACT - 1e-9 || lateReach)) {
      resolveContact();
      if (state.phase !== 'pitch') return;
    }
    if (caughtBall && (!state.swing || state.swing.done)) {
      if (!state.swing) emit({ type: 'take' });
      callPitch(state.swing || inZone(pitch.plateX, pitch.plateY) ? 'strike' : 'ball');
    }
  }
  /** After a pitch that was not hit, the catcher lobs the ball back to the mound. */
  function stepReturnToss() {
    const { ball, phaseT } = state, start = 0.35, dur = 0.8;
    if (!caughtBall || resultTime < start + dur || state.outs >= 3) return;
    if (!tossing && phaseT >= start - 0.3) { tossing = true; tossFrom = { ...ball }; setAction(fielders.C, 'throw', true); }
    if (!tossing || phaseT < start) return;
    const s = Math.min(1, (phaseT - start) / dur), p = fielders.P;
    ball.x = tossFrom.x + (p.x - tossFrom.x) * s;
    ball.z = tossFrom.z + (p.z + 1 - tossFrom.z) * s;
    ball.y = tossFrom.y + (4 - tossFrom.y) * s + 4 * 2.6 * s * (1 - s);
    if (s >= 1 && ball.visible) { ball.visible = false; setAction(p, 'catch', true); }
  }

  if (clutch) {
    const on = applyMoment(state, clutch);
    startHalf(state); beginHalf(false);
    state.outs = clutch.outs; state.moment = { ...clutch, won: null };
    if (clutch.tired) { state.pitcher.fatigue = clutch.tired; state.pitcher.pitchCount = Math.round(12 + clutch.tired * (45 + state.pitcher.stamina)); }
    on.forEach((player, i) => {
      if (!player) return;
      const at = leadSpot(i + 1), a = createActor(player, 'runner', battingSide(state), at.x, at.z);
      a.base = i + 1; state.bases[i] = player; state.actors.push(a);
    });
  } else { startHalf(state); beginHalf(false); }
  beginPrePitch(OPENING_WAIT);

  return {
    state,
    update(dt) {
      state.phaseT += dt;
      for (const a of state.actors) a.actionT += dt;
      switch (state.phase) {
        case 'prePitch': stepPrePitch(dt); break;
        case 'windup':
          moveIdleActors(dt);
          if (fielders.P.actionT >= WINDUP_RELEASE - 1e-9) releasePitch();
          break;
        case 'pitch': stepPitch(dt); break;
        case 'inPlay': {
          const res = play.step(dt);
          if (drill) { if (res || derbySettled(play)) finishDrillPlay(); } else if (res) finishPlay(res);
          break;
        }
        case 'result':
          moveIdleActors(dt);
          if (ballHolder) carryBall(state.ball, ballHolder, dt); else stepReturnToss();
          if (state.phaseT >= resultTime) finishResult();
          break;
        case 'halfBreak':
          moveIdleActors(dt);
          if (state.phaseT >= resultTime) beginPrePitch();
          break;
        default: break;
      }
    },
    drainEvents() { const e = events; events = []; return e; },
    input: {
      setPci(x, y) {
        if (!Number.isFinite(x) || !Number.isFinite(y) || (state.swing && state.phase === 'pitch')) return;
        if (lesson && !lesson.aiming) return; // the circle aims itself for now
        state.pci.x = clamp(x, -1.7, 1.7); state.pci.y = clamp(y, 0.5, 4.6);
      },
      swing(kind = 'normal', age = 0) {
        // Only a live pitch can be swung at. Presses in the windup are ignored; just after the catch they get an answer but no swing.
        if (state.userRole !== 'bat') return false;
        if (state.phase !== 'pitch' || caughtBall) return lateSwing(kind);
        if (state.swing) return false;
        startSwing(derby || (kind === 'power' && !lesson) ? 'power' : 'normal', pressAge(age));
        return true; // nobody bunts in a derby
      },
      selectPitch(id) { if (PITCH_IDS.has(id) && !state.meter.active) state.pitchSel.type = id; },
      setAim(x, y) {
        if (!Number.isFinite(x) || !Number.isFinite(y) || state.meter.active) return; // the target locks once the meter runs
        state.pitchSel.aimX = clamp(x, -1.7, 1.7); state.pitchSel.aimY = clamp(y, 0.6, 4.5);
      },
      meterPress(age = 0) {
        if (state.userRole !== 'pitch' || state.phase !== 'prePitch') return;
        if (state.meter.active) stopMeter(pressAge(age)); else meterQueued = true; // starts as soon as everyone is set
      },
      skip() {
        if ((state.phase === 'result' || state.phase === 'halfBreak') && state.phaseT > 0.3) resultTime = Math.min(resultTime, state.phaseT);
      },
    },
    timing,
    /** Test hooks; not part of the view contract. */
    debug: { get play() { return play; }, get fielders() { return fielders; }, runnerActors },
  };
}
