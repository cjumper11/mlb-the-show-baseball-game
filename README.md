# Night Duel Baseball

A 3D baseball game for your browser, on a computer or a phone, built around the duel between pitcher and batter. Three innings against the computer, with fictional teams and players.

## Play it

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm run build
```

Then open `dist/index.html` in your browser. It works offline.

## Controls

| | Batting | Pitching |
|---|---|---|
| Mouse | Move the contact circle | Aim the pitch |
| Left click or Space | Normal swing | Start the meter, then stop it in the band |
| Right click or Shift | Power swing (smaller circle) | |
| 1 to 4 | | Fastball, curveball, slider, changeup |

Enter skips waits, Esc or P pauses, M mutes. Start on Rookie while you learn the timing.

## Publishing

Every push to `main` runs the tests, builds the game and puts it on GitHub Pages (`.github/workflows/publish.yml`). If a test fails, the live game stays as it was.

## Code

- `src/game`: rules, pitching, hitting, fielding and the computer opponent (no graphics)
- `src/view`: stadium, players, camera, controls, scoreboard and sound
- `docs/DESIGN.md`: design, and how the two halves connect
- `npm test`: runs the tests (about three minutes)

This is a fan-style original game. It isn't affiliated with MLB or MLB The Show.
