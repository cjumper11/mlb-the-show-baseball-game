// Mouse and keyboard to game.input. Only the canvas receives aiming and swing clicks, so the HUD can never swing the bat.
/** After a pitch is taken a press is a late swing for a moment, and from then on it means get on with it. After a swing the first presses are strays, and the verdict is still being read. */
export const strayPress = (s, answered) => s.phaseT < (s.swing || answered ? 0.7 : 0.36);

export function createInput(canvas, { camera, audio, onPause, onMute, onSkip, onMeter, onTouch, onHurry, pitchTypes }) {
  let answered = null, game = null, enabled = false, nx = 0, ny = 0, moved = false;
  const p = { x: 0, y: 0 };
  // A finger drags the aim from wherever it lands, so it never covers the spot being aimed at.
  const finger = { id: null, x: 0, y: 0 }, spot = { bat: { x: 0, y: 2.5 }, pitch: { x: 0, y: 2.5 } }, a = { x: 0, y: 0 }, b = { x: 0, y: 0 };
  let touching = false;
  const TOUCH_GAIN = 1.2;
  function sendSpot() {
    if (!game || !enabled) return;
    if (game.state.userRole === 'bat') game.input.setPci(spot.bat.x, spot.bat.y); else game.input.setAim(spot.pitch.x, spot.pitch.y);
  }
  function dragTo(x, y) {
    const r = canvas.getBoundingClientRect(), ndc = (cx, cy, o) => camera.toPlate(((cx - r.left) / r.width) * 2 - 1, 1 - ((cy - r.top) / r.height) * 2, o);
    ndc(finger.x, finger.y, a); ndc(x, y, b);
    finger.x = x; finger.y = y;
    if (!game || !enabled) return;
    const s = spot[game.state.userRole === 'bat' ? 'bat' : 'pitch'];
    s.x = Math.max(-1.7, Math.min(1.7, s.x + (b.x - a.x) * TOUCH_GAIN)); s.y = Math.max(0.6, Math.min(4.5, s.y + (b.y - a.y) * TOUCH_GAIN));
    sendSpot();
  }
  const keyToPitch = new Map(pitchTypes.map((t, i) => [String(t.key ?? i + 1), t.id]));

  function aim() {
    if (touching) { sendSpot(); return; }
    if (!game || !enabled || !moved) return;
    camera.toPlate(nx, ny, p);
    if (game.state.userRole === 'bat') game.input.setPci(p.x, p.y); else game.input.setAim(p.x, p.y);
  }
  function point(e) {
    const r = canvas.getBoundingClientRect();
    nx = ((e.clientX - r.left) / r.width) * 2 - 1; ny = 1 - ((e.clientY - r.top) / r.height) * 2; moved = true;
    aim();
  }
  let frameAt = 0, frameLag = 0;
  /** Seconds between the last simulated moment and this press: presses land between frames, and that must not read as early. */
  const ageOf = (stamp) => (stamp > 0 && frameAt > 0 ? (stamp - frameAt) / 1000 - frameLag : 0);
  function act(kind, stamp) {
    const s = game.state;
    if (s.phase === 'result' && s.userRole === 'bat') {
      if (game.input.swing(kind)) { answered = s.pitch; return; }
      if (strayPress(s, answered === s.pitch)) return;
    }
    if (s.phase === 'result' || s.phase === 'halfBreak') { if (s.phaseT > 0.35) onSkip(); return; }
    if (s.phase === 'inPlay') { if (s.phaseT > 1.1) onHurry?.(); return; }
    if (s.userRole === 'bat') game.input.swing(kind, ageOf(stamp)); else if (kind === 'normal' || s.meter.active) { onMeter(); game.input.meterPress(ageOf(stamp)); }
  }
  const live = () => game && enabled;

  let touchedAt = -1e9; // browsers replay a tap as a mouse move; that must not drag the aim to the button just tapped
  window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { touching = true; touchedAt = performance.now(); } }, { capture: true });
  window.addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') touchedAt = performance.now(); }, { capture: true });
  const onMove = (e) => {
    if (e.pointerType !== 'touch' && performance.now() - touchedAt < 1000) return;
    if (e.pointerType === 'touch') { if (e.pointerId === finger.id) dragTo(e.clientX, e.clientY); return; }
    touching = false;
    const list = e.getCoalescedEvents?.(); // use the newest sample the browser has
    point(list && list.length ? list[list.length - 1] : e);
  };
  const onDown = (e) => {
    audio.unlock();
    if (e.pointerType === 'touch') {
      touching = true; onTouch?.();
      if (!live()) return;
      const ph = game.state.phase;
      if (ph === 'result' || ph === 'halfBreak') { if (game.state.phaseT > 0.4) onSkip(); }
      if (ph === 'inPlay' && game.state.phaseT > 1.1) onHurry?.();
      if (finger.id === null) { finger.id = e.pointerId; finger.x = e.clientX; finger.y = e.clientY; }
      return;
    }
    if (!live()) return;
    point(e);
    if (e.button === 0) act('normal', e.timeStamp); else if (e.button === 2) act('power', e.timeStamp);
  };
  const onKey = (e) => {
    audio.unlock();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === 'm' || k === 'M') { if (!e.repeat) onMute(); return; }
    if (k === 'Escape' || k === 'p' || k === 'P') { if (!e.repeat && game) { e.preventDefault(); onPause(); } return; }
    if (!live()) return;
    if (k === ' ' || k === 'Enter' || k === 'Shift') {
      e.preventDefault();
      if (e.repeat) return;
      if (k === 'Enter') { if (game.state.phase === 'inPlay') act('normal'); else if ((game.state.phase === 'result' || game.state.phase === 'halfBreak') && game.state.phaseT > 0.15) onSkip(); } else act(k === ' ' ? 'normal' : 'power', e.timeStamp);
    } else if (!e.repeat && keyToPitch.has(k) && game.state.userRole === 'pitch') { game.input.selectPitch(keyToPitch.get(k)); audio.ui(); }
  };
  const noMenu = (e) => e.preventDefault();
  const unlock = () => audio.unlock();
  window.addEventListener('pointermove', onMove, { passive: true });
  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointerdown', unlock, { capture: true });
  const lift = (e) => { if (e.pointerId === finger.id) finger.id = null; };
  window.addEventListener('pointerup', lift); window.addEventListener('pointercancel', lift);
  // iOS lets sound start only when a finger lifts, and suspends it again after a call or a locked screen
  for (const t of ['pointerup', 'touchend', 'click']) window.addEventListener(t, unlock, { capture: true });
  window.addEventListener('keydown', onKey);
  canvas.parentElement.addEventListener('contextmenu', noMenu);

  return {
    attach(g) { game = g; for (const k in spot) { spot[k].x = 0; spot[k].y = 2.5; } },
    setEnabled(v) { enabled = v; if (v) aim(); },
    /** From the on-screen buttons. */
    press(kind, stamp) { audio.unlock(); touching = true; if (live()) { sendSpot(); act(kind, stamp); } },
    /** at: when this frame began (ms). lag: how far the drawn moment trails the simulation (s). */
    frame(at, lag) { frameAt = at; frameLag = lag; },
    /** Re-send the pointer when roles change or a new pitch is set up. */
    refresh: aim,
  };
}
