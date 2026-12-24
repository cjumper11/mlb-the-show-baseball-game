import * as G from './game/index.js';
import { createView } from './view/index.js';

const STEP = 1 / 120;
const view = createView(document.getElementById('app'), { constants: G });
let game = null, paused = false, acc = 0, hold = 0, last = performance.now(), lastDifficulty = 'veteran', lastMode = 'game', lastMoment = null;

function start({ difficulty, mode = 'game', moment = null }) {
  lastDifficulty = difficulty; lastMode = mode; lastMoment = moment;
  game = G.createGame({ seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0, difficulty, innings: 3, mode, moment });
  paused = false; acc = hold = 0;
  view.attach(game);
  window.__game = game;
}
function menu() { game = null; paused = false; view.showMenu(start); }
function setPaused(p) {
  if (!game || paused === p || (p && game.state.phase === 'gameOver')) return;
  paused = p;
  view.setPaused(p, { onResume: resume, onQuit: () => { setPaused(false); menu(); } });
}
/** Coming back in the middle of a pitch, the game waits a moment so the hand can return to the bat. */
function resume() { hold = /pitch|windup/.test(game.state.phase) ? 0.8 : 0; setPaused(false); }
view.onPause = () => { if (paused) resume(); else setPaused(true); };
view.onRematch = () => start({ difficulty: lastDifficulty, mode: lastMode, moment: lastMoment });
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });
window.addEventListener('blur', () => setPaused(true));

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (game && !paused && hold > 0) hold -= dt;
  else if (game && !paused) {
    acc += dt * (view.timeScale ?? 1);
    while (acc >= STEP) { view.beforeStep(); game.update(STEP); acc -= STEP; }
    view.onEvents(game.drainEvents());
  }
  view.render(acc / STEP, dt);
}
menu();
requestAnimationFrame(frame);
