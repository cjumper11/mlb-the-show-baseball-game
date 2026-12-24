// The first lesson on screen: what this pitch is for, a mark for each swing, and one way out.
import { $, cls, el, show, text } from './dom.js';

export const LESSON_CSS = `
.nd.lesson .nd-bug,.nd.lesson .nd-card{display:none}
.nd-lesson{position:absolute;left:1.2em;top:1.1em;padding:.6em .9em .75em;width:19em}
.nd-lesson b{display:block;font-size:1.45em;line-height:1.15}.nd-lesson p{margin:.15em 0 .6em;font-weight:600;color:#cfd8e6;font-size:1.05em}
.nd-lesson .row{display:flex;align-items:center;justify-content:space-between}
.nd-marks{display:flex;gap:.32em}.nd-marks u{width:.95em;height:.95em;border-radius:50%;border:.14em solid #64738c;display:block}.nd-marks u:nth-child(4){margin-left:.5em}
.nd-marks u.now{border-color:#eef2f8}.nd-marks u.good{background:#7ff0d0;border-color:#7ff0d0}.nd-marks u.early{background:#5fb4ff;border-color:#5fb4ff}.nd-marks u.late{background:#ff8a3d;border-color:#ff8a3d}.nd-marks u.take{background:#64738c}
.nd-lesson .nd-btn{white-space:nowrap;padding:.4em .9em;font-size:1em!important}
.nd.lesson:not(.tall,.flat) .lefty .nd-read,.nd.lesson:not(.tall,.flat) .lefty .nd-time{margin-top:2.4em}
.nd.tall .nd-lesson{left:1em;top:1em;width:calc(100vw - 2em - 112px)}
`;

/** Has this player any need of it? Anyone who has seen a pitch before does not. */
export const needsLesson = (get) => !+get('lesson', 0) && !+get('hintBat', 0);

export function createLessonHud(root, { onLeave }) {
  const box = el(`<div class="nd-lesson nd-panel" hidden><b></b><p></p><div class="row"><div class="nd-marks" role="img">${'<u></u>'.repeat(6)}</div><button class="nd-btn" data-k="leave" tabindex="-1"></button></div></div>`, root);
  const head = $(box, 'b'), line = $(box, 'p'), marks = $(box, '.nd-marks'), dots = [...marks.children], leave = $(box, '[data-k=leave]');
  leave.addEventListener('click', onLeave);
  return {
    /** toGame: this lesson leads into a game rather than back to the title. */
    update(s, toGame) {
      const l = s?.lesson;
      cls(root, 'lesson', !!l); show(box, !!l);
      if (!l) return;
      text(leave, s.phase === 'gameOver' ? (toGame ? 'Play ball' : 'Main menu') : toGame ? 'Skip practice' : 'Main menu');
      // the heading changes with the next pitch, not under the last swing's answer
      if (s.phase === 'gameOver') { text(head, 'Practice over'); text(line, toGame ? 'Your game is next.' : 'Come back any time.'); } else if (s.phase === 'result') { /* leave it */ } else if (l.aiming) { text(head, 'Now aim as well'); text(line, 'Put the circle on the cross.'); } else { text(head, 'Practice: when to swing'); text(line, 'The circle aims itself.'); }
      for (let i = 0; i < dots.length; i++) { const c = l.marks[i] ?? (i === l.pitch ? 'now' : ''); if (dots[i].className !== c) dots[i].className = c; }
      marks.setAttribute('aria-label', `Pitch ${Math.min(l.pitch + 1, l.limit)} of ${l.limit}`);
    },
  };
}
