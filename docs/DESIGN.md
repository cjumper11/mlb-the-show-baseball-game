# Night Duel Baseball: design and contract

## Intent
Browser baseball inspired by MLB The Show, centred on the pitcher/batter duel. Approved by the user.
Must feel smooth and be easy to read. Not a goal: realism parity, real MLB names, logos or players,
manual fielding, stealing, seasons, career mode.

- 3D from behind the plate, night stadium, simple stylized players. Mouse + keyboard, desktop browser.
- Hitting: move contact circle (PCI), time the swing; normal or power. Timing => spray, placement => quality.
- Pitching: fastball/curveball/slider/changeup, aim, accuracy meter, fatigue.
- Ball in play: camera follows; fielders and runners automatic.
- 3 innings vs computer, 3 difficulties, balls/strikes/outs, extra innings. User is AWAY (bats first).
- Two fictional teams, players rated contact/power/speed, pitchers also velocity/control/stamina.
- TV scoreboard, pitch speed, exit velocity, distance.

## Approaches
Three.js in one static page (chosen: no install, real 3D); 2D canvas (loses pitch depth);
Unity (editor and install needed). Logic is renderer-free so it can be tested in Node.

## Ownership
- GAME agent: src/game/**, test/**. No DOM, no three.js, no Date/Math.random (seeded RNG).
- VIEW agent: src/view/**, dev/**. Never mutates game state or decides rules.
- Integrator: src/main.js, build.mjs, package.json, docs/. Agents do not edit these; report requested changes.

## Coordinates
Feet and seconds. Origin = home plate, y up, centre field = -z, first base side = +x (three.js native).
Rubber (0,0,-60.5). Bases 90 ft: 1B (63.6,0,-63.6), 2B (0,0,-127.3), 3B (-63.6,0,-63.6).
Strike zone on plane z=0: x in [-0.83,0.83], y in [1.5,3.5]. Fence: 330 ft at the lines, 400 ft centre,
10 ft high; exported as fenceDistance(angleRad), angle 0 = centre, + = right field.

## Contract: src/game/index.js
export createGame({seed, difficulty:'rookie'|'veteran'|'legend', innings=3}) -> game
export constants BASES, ZONE, FENCE_HEIGHT, fenceDistance, PITCH_TYPES (array of {id,name,key}; ids fastball,curveball,slider,changeup)

game.update(dt)            fixed step, always called with 1/120
game.drainEvents() -> []   events since last call
game.input:
  setPci(x,y)              batting contact circle, feet on zone plane (clamped by game)
  swing('normal'|'power')
  selectPitch(id)  setAim(x,y)
  meterPress()             1st press starts meter, 2nd stops it and starts the windup
  skip()                   shortens result/halfBreak waits
game.state (stable object, mutated in place, read-only to view):
  phase 'prePitch'|'windup'|'pitch'|'inPlay'|'result'|'halfBreak'|'gameOver', phaseT seconds in phase
  userRole 'bat'|'pitch', inning (1..), half 'top'|'bottom', balls, strikes, outs
  teams {away,home}: {name, abbr, primary, secondary (hex strings), runs, hits, lineScore:[..]}
  bases [r1,r2,r3] player or null
  batter {name, number, hand:'L'|'R', contact, power, speed, today:'1-2'}
  pitcher {name, number, hand, velocity, control, stamina, fatigue 0..1, pitchCount}
  pci {x,y,r}              r = contact radius in feet, normal swing
  pitchSel {type, aimX, aimY}
  meter {active, value 0..1, target 0..1, window}   value sweeps up then back
  ball {x,y,z,visible}     live position in every phase it is visible
  pitch null or {type,mph,t,duration,plateX,plateY} (view must NOT reveal plateX/Y before arrival)
  swing null or {type,t}   swing clock; bat meets the ball at t=0.15.
                           The user's starts at 0.08, so the ideal press is 0.07 s before the plate. err, dx, dy, aimX/Y/Z are set at the press
  guide null or {x,y,k,timing}  aid for rookie (spot and moment) and veteran (spot only, late)
  actors [{id, role, team:'away'|'home', x, z, facing(rad, 0 = faces -z, + turns toward +x), action, actionT, hand, number}]
    roles: P C 1B 2B 3B SS LF CF RF, batter, runner. ids stable for as long as the actor is on field
    actions: idle, ready, windup (release at actionT=1.0), swing, run, field, throw, catch, celebrate
  lastResult null or {text, detail}
  reads null or {pitchId: 0..1} while the user pitches: how ready the hitter is for each pitch
  mode 'game'|'derby'|'moment'; moment null or {id, name, text, ask, goal, won: null|true|false}; derby null or {outs, limit, homers, longest, total, streak, bestStreak, last}
  winner null|'away'|'home'
Events {type,...}: pitchReleased{mph,pitchType}, swing{kind}, contact{exitVelo,launchAngle,quality 0..1},
  whiff, take, call{call:'ball'|'strike'|'foul', x,y, timing:null|'early'|'good'|'late', timingMs},
  catch, throw, bounce, wall, homeRun{distance}, hitResult{text,distance,exitVelo}, out{kind},
  strikeout{looking}, walk, run{team,count}, inningChange, gameOver{winner}

## Contract: src/view/index.js
export createView(container, {constants}) -> view
view.attach(game)          new game; reset visuals
view.render(alpha, frameDt)  once per animation frame; alpha 0..1 is the fraction to the next sim step
view.beforeStep()          called before each update(); copy previous positions for interpolation
view.onEvents(events)      once per frame with drained events
view.showMenu(onStart)     title screen; onStart({difficulty})
view.setPaused(bool, {onResume,onQuit})
view.onRematch / view.onPause   callback properties set by main
View owns input: it listens to mouse/keyboard and calls game.input. It also exposes view.timeScale (default 1),
which main multiplies into sim time, for brief hit-stop or slow motion only during inPlay/result.
