// Fictional clubs. Batters are listed in batting order; ratings are 0-100.
const B = (name, number, pos, hand, contact, power, speed) => ({ name, number, pos, hand, contact, power, speed });

// stuff: per-pitch [mph offset, extra drop ft, extra arm-side run ft]. mix: base usage in PITCH_TYPES order.
const AWAY = {
  name: 'Harbor City Gulls', abbr: 'HCG', primary: '#0f6e84', secondary: '#f4c542',
  pitcher: { // power righty: riding fastball, hard sweeping slider
    name: 'Dario Quill', number: 41, hand: 'R', velocity: 78, control: 66, stamina: 70, mix: [50, 9, 27, 14],
    stuff: { fastball: [0, -0.35, 0], curveball: [1, -0.5, 0], slider: [1.5, -0.2, -0.35], changeup: [0, 0, 0.1] },
  },
  batters: [
    B('Milo Tarrant', 7, 'CF', 'L', 78, 38, 92), B('Kenji Ostrow', 12, '2B', 'R', 84, 44, 74),
    B('Andre Vell', 24, 'RF', 'L', 74, 76, 62), B('Bruno Castellane', 44, '1B', 'R', 62, 94, 34),
    B('Silas Penhallow', 19, 'DH', 'L', 68, 82, 40), B('Teo Marchetti', 5, '3B', 'R', 66, 68, 56),
    B('Oren Fisk', 31, 'LF', 'R', 60, 64, 70), B('Lucho Abrante', 2, 'SS', 'R', 70, 36, 84),
    B('Wade Pickering', 28, 'C', 'R', 52, 58, 28),
  ],
};
const HOME = {
  name: 'Iron Valley Comets', abbr: 'IVC', primary: '#a3262e', secondary: '#e8e4d8',
  pitcher: { // crafty lefty: sinking fastball, big slow curve, fading changeup
    name: 'Hollis Ravenscar', number: 33, hand: 'L', velocity: 66, control: 74, stamina: 78, mix: [44, 21, 11, 24],
    stuff: { fastball: [0, 0.35, 0.35], curveball: [-1.5, 0.6, -0.2], slider: [-0.5, 0, 0.2], changeup: [-1, 0.3, 0.3] },
  },
  batters: [
    B('Jory Lindqvist', 3, 'SS', 'R', 80, 42, 88), B('Emeka Strand', 11, 'CF', 'L', 76, 52, 90),
    B('Rafe Donnelly', 27, '3B', 'R', 78, 72, 54), B('Goran Halloway', 50, 'DH', 'L', 64, 92, 30),
    B('Curtis Yamane', 22, 'RF', 'R', 70, 80, 60), B('Nico Bellweather', 16, '1B', 'L', 66, 74, 38),
    B('Pax Underhill', 9, 'LF', 'L', 62, 56, 76), B('Sam Okonjo', 8, 'C', 'R', 58, 62, 32),
    B('Felix Arroway', 4, '2B', 'R', 72, 30, 80),
  ],
};

function build(side, t) {
  return {
    name: t.name, abbr: t.abbr, primary: t.primary, secondary: t.secondary,
    runs: 0, hits: 0, errors: 0, lineScore: [], nextBatter: 0, lineup: t.batters.map((b) => b.name),
    batters: t.batters.map((p) => ({ ...p, id: `${side}-${p.number}`, today: '0-0' })),
    pitcher: { ...t.pitcher, id: `${side}-${t.pitcher.number}`, fatigue: 0, pitchCount: 0 },
  };
}
export const createTeams = () => ({ away: build('away', AWAY), home: build('home', HOME) });
