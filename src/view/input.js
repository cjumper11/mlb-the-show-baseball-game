// Mouse and keyboard to game.input. Only the canvas receives aiming and swing clicks, so the HUD can never swing the bat.
export function createInput(canvas, { camera, audio, onPause, onMute, onSkip, onMeter, pitchTypes }) {
  let game = null, enabled = false, nx = 0, ny = 0, moved = false;
  const p = { x: 0, y: 0 };
  const keyToPitch = new Map(pitchTypes.map((t, i) => [String(t.key ?? i + 1), t.id]));

  function aim() {
    if (!game || !enabled || !moved) return;
    camera.toPlate(nx, ny, p);
    if (game.state.userRole === 'bat') game.input.setPci(p.x, p.y); else game.input.setAim(p.x, p.y);
  }
  function point(e) {
    const r = canvas.getBoundingClientRect();
    nx = ((e.clientX - r.left) / r.width) * 2 - 1; ny = 1 - ((e.clientY - r.top) / r.height) * 2; moved = true;
    aim();
  }
  function act(kind) {
    const s = game.state;
    if (s.phase === 'result' || s.phase === 'halfBreak') { if (s.phaseT > 0.4) onSkip(); return; }
    if (s.userRole === 'bat') game.input.swing(kind); else if (kind === 'normal' || s.meter.active) { onMeter(); game.input.meterPress(); }
  }
  const live = () => game && enabled;

  const onMove = (e) => {
    const list = e.getCoalescedEvents?.(); // use the newest sample the browser has
    point(list && list.length ? list[list.length - 1] : e);
  };
  const onDown = (e) => {
    audio.unlock();
    if (!live()) return;
    point(e);
    if (e.button === 0) act('normal'); else if (e.button === 2) act('power');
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
      if (k === 'Enter') { if ((game.state.phase === 'result' || game.state.phase === 'halfBreak') && game.state.phaseT > 0.15) onSkip(); } else act(k === ' ' ? 'normal' : 'power');
    } else if (!e.repeat && keyToPitch.has(k) && game.state.userRole === 'pitch') { game.input.selectPitch(keyToPitch.get(k)); audio.ui(); }
  };
  const noMenu = (e) => e.preventDefault();
  const unlock = () => audio.unlock();
  window.addEventListener('pointermove', onMove, { passive: true });
  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointerdown', unlock, { capture: true });
  window.addEventListener('keydown', onKey);
  canvas.parentElement.addEventListener('contextmenu', noMenu);

  return {
    attach(g) { game = g; },
    setEnabled(v) { enabled = v; if (v) aim(); },
    /** Re-send the pointer when roles change or a new pitch is set up. */
    refresh: aim,
  };
}
