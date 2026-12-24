import * as G from './game/index.js';
import { createView } from './view/index.js';

const STEP = 1 / 120;
const view = createView(document.getElementById('app'), { constants: G });
let game = null, paused = false, acc = 0, last = performance.now(), lastDifficulty = 'veteran', lastMode = 'game', lastMoment = null;

function start({ difficulty, mode = 'game', moment = null }) {
  lastDifficulty = difficulty; lastMode = mode; lastMoment = moment;
  game = G.createGame({ seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0, difficulty, innings: 3, mode, moment });
  paused = false; acc = 0;
  view.attach(game);
  window.__game = game;
}
function menu() { game = null; paused = false; view.showMenu(start); }
function setPaused(p) {
  if (!game || paused === p) return;
  paused = p;
  view.setPaused(p, { onResume: () => setPaused(false), onQuit: () => { setPaused(false); menu(); } });
}
view.onPause = () => setPaused(!paused);
view.onRematch = () => start({ difficulty: lastDifficulty, mode: lastMode, moment: lastMoment });
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (game && !paused) {
    acc += dt * (view.timeScale ?? 1);
    while (acc >= STEP) { view.beforeStep(); game.update(STEP); acc -= STEP; }
    view.onEvents(game.drainEvents());
  }
  view.render(acc / STEP, dt);
}
menu();
requestAnimationFrame(frame);
