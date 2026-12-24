// The first lesson: six slow, straight pitches. The first three are about when to swing, so the circle aims itself;
// the last three add the aim. Nothing here can be won, lost or failed, and every pitch counts, swung at or not.
export const LESSON_TIMING = 3, LESSON_PITCHES = 6;

// Real Rookie pitches are stretched 1.9 times, so the lesson steps down towards them.
// Where they cross, feet. The aiming half starts close to the middle, then makes the circle travel.
const SPOTS = [[0, 2.5], [0, 2.5], [0, 2.5], [-0.25, 2.3], [0.4, 2.9], [-0.45, 2.05]];

export const lessonBatter = 2; // bats left, so he stands clear of the instructions
export const createLesson = () => ({ pitch: 0, limit: LESSON_PITCHES, aiming: false, marks: [] });
export const lessonLevel = (level) => ({ ...level, window: level.window * 1.1, guide: 'full' });
export const lessonPitch = (l) => ({ type: 'fastball', aimX: SPOTS[l.pitch][0], aimY: SPOTS[l.pitch][1], miss: 0, exact: true, flight: l.aiming ? 2.4 : 2.9 });

/** Scores one pitch: 'good' on time, 'early', 'late', or 'take'. Returns true when that was the last one. */
export function scoreLesson(l, mark) {
  l.marks.push(mark); l.pitch++;
  l.aiming = l.pitch >= LESSON_TIMING;
  return l.pitch >= l.limit;
}
