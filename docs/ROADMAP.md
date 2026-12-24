# Roadmap

Ranked by value for effort. First round of research, taken while the hitting rework was still in progress; file references and numbers may have moved.

**Status, 24 December.** Built: items 1, 2, 3, 5, 7, 8, 11 and 13 (a first lesson); the calibration half of 4; most of 9 (louder crowd on deep balls, hush on big pitches, mitt pop, new bat and crowd sound) and 18 (lighter scene, quality that steps both ways); part of 6 and 12; and modes A (clutch moments, without the daily seed) and B (home run derby). Tried and left out: 16, because it moved double plays and triples further from real rates. Next: 15 (more pitch types), 17 (accessibility options), and the optional adaptive level in 4. The tables below describe the game before this work.

**Labels.** **[S]** sourced, link given. **[M]** measured on this code. **[C]** read in the code. **[J]** judgement.
**Source caveat.** Pages could not be opened from the research environment, so every [S] fact comes from search-result extracts, not a full read of the page. Where a search returned several pages, the link is the most likely one. Check a figure on its page before hard-coding it.
**Effort.** S: under half a day. M: one to three days. L: more than that. (Human-developer scale, [J].)

## Do next

1. **Widen the spread of batted balls** (item 1). Balls in play become hits far too often, mostly because contact is bunched into line drives.
2. **Stamp swings with the real press time** (item 2). Every press is currently recorded early by up to one frame.
3. **Answer very late swings** (item 3). They are dropped in silence and read as "Called strike".
4. **Calibrate timing, then adapt the window** (item 4). As timing scatter goes from 30 ms to 60 ms (with aim loosening too), a Veteran average falls from .440 to .179.
5. **Give the CPU pitcher real waste pitches** (item 5). Walks and pitch recognition barely exist at the moment.

Items 1 and 5 were tried together on a copy; see "Trial" below.

## Where the simulation differs from MLB

[M] Veteran, the test suite's `average` scripted user, 400 games, seeds 20000 up. The scripted user is a model of a person, not a person.

| | User bats | CPU bats | MLB | Source |
|---|---|---|---|---|
| Batting average | .366 | .305 | .245 | [S][ap] |
| Average on balls in play | .380 | .337 | .291 | [S][espn] |
| Strikeouts per plate appearance | 10.8% | 18.4% | about 22% | [S][espn] |
| Walks per plate appearance | 3.4% | 1.0% | about 8.5% (AL pitching table) | [S][statmuse] |
| Whiffs per swing | 8.2% | 13.9% | 25.3% | [S][savant] (a) |
| Contact on swings in the zone | 91.9% | 87.2% | 82.7% | [S][savant] (a) |
| Contact on swings outside the zone | 91.6% | 82.0% | 55.3% | [S][savant] (a) |
| Pitches in the zone | 60.5% | 60.2% | 50.6% | [S][savant] (a) |
| Swing rate | 51.2% | 50.0% | 47.8% | [S][savant] (a) |
| Chase rate | 28.9% | 27.9% | 28.2% | [S][savant] (a) |
| First-pitch swings | 46.1% | 41.9% | 32.1% | [S][savant] (a) |
| Ground balls / line drives | 32% / 39% | 29% / 36% | 42% / 20% (2024) | [S][rotoballer] (b) |
| Average on ground balls | .333 | .310 | about .239 | [S][tht] (c) |
| Runs per nine innings | 7.4 | 5.2 | 4.45 per game | [S][bref] |
| Home to first | 3.73 to 4.14 s | same | 4.30 s right, 4.26 s left | [S][fg-home] |

(a) The Savant row was returned without its headers. The labels follow Savant's usual column order, so they are an inference.
(b) Ours use launch angle (ground ball under 10 degrees, line drive 10 to 25) [S][fg-la]. The league figures may use scorers' labels, so compare direction, not decimals.
(c) An older FanGraphs table that also gives line drives .685 and fly balls .207.

**Already right, leave alone:** pitch speeds (ours 94 to 95 fastball, 85 to 88 slider, 77 to 80 curveball, 83 to 85 changeup [M]; league 94.0, 84.8, 80.5, 85.9 [S][rotowire]); chase rate; running speeds of 25.5 to 29.5 ft/s [M] against a league average of 27 and a range of about 23 to 30 [S][sprint]. Throwing one pitch to one spot is punished: all five plans tried on Veteran and Legend gave the CPU .421 or better and won at most 33% of games [M].

**Realism is not the goal for whiffs.** The player should miss less often than a professional. Suggested targets for the `average` user [J]:

| | Rookie | Veteran | Legend |
|---|---|---|---|
| Batting average | .330 to .380 | .280 to .320 | .230 to .270 |
| Whiffs per swing | 3 to 8% | 10 to 15% | 18 to 25% |
| Strikeouts | 5 to 12% | 14 to 20% | 20 to 26% |
| Walks | 4 to 7% | 6 to 9% | 8 to 11% |

Rookie currently gives .479, 0.7% whiffs and 12.6 runs per nine innings [M]. That is easy enough that good timing stops mattering [J].

### Trial: items 1 and 5 together

[M] Tried on a copy, not in the project. Same seeds, 400 Veteran games.

| | Average | BABIP | GB / LD | K | BB | HR | Runs/9 | User wins |
|---|---|---|---|---|---|---|---|---|
| User, now | .366 | .380 | 32 / 39 | 10.8% | 3.4% | 3.9% | 7.4 | 60% |
| User, trial | .318 | .319 | 38 / 31 | 9.8% | 6.1% | 4.2% | 5.9 | 54% |
| CPU, now | .305 | .337 | 29 / 36 | 18.4% | 1.0% | 4.3% | 5.2 | |
| CPU, trial | .300 | .309 | 35 / 31 | 14.3% | 1.2% | 4.8% | 5.1 | |

Values used: `spray` noise 6 to **12**; launch base 13 to **11**; launch noise `11 - 3q + 5m` to **`17 - 5q + 5m`**; `waste` .58 / .27 / .46 to **.70 / .36 / .60**; two-strike zone-swing bonus .17 to **.27**.
Costs: hits on near-perfect swings fell from 59% to 53% (item 6 covers this), and CPU strikeouts fell because the last change removes called third strikes without adding whiffs. Hold that change until item 7.

## Within the current scope

### 1. Widen the spread of batted balls (S, medium risk)
- **Problem.** Well-timed balls go up the middle at line-drive height. In `batting.js` spray noise is 6 degrees and launch noise about 8 to 16 [C]. Line drives fall for hits about 57% of the time and make up 39% of balls in play [M].
- **Change.** Use the trial values above. Going further (spray 15, launch `21 - 4q + 5m`) overshot, to .261 on balls in play [M]. Changing spray alone did nothing useful [M].
- **Player effect.** Real grounders, fly balls and gappers instead of the same liner; fewer endless innings.
- **Verify.** `season()` on Veteran: BABIP .300 to .330, ground balls 37 to 44%, line drives 25 to 32%.

### 2. Stamp swings with the real press time (S, low risk)
- **Problem.** `startSwing` records `state.pitch.t`, which only advances inside the animation frame [C]. Browsers deliver a click straight away rather than waiting for the frame [S][chrome], so the press is recorded against the previous frame. That is 0 to 16.7 ms early at 60 Hz (mean 8.3) and 0 to 33 ms at 30 Hz (mean 16.7) [arithmetic from the code]. "Perfect" is only 20 ms wide on each side.
- **Change.** Pass the age of the press with the swing, using `event.timeStamp`, which is when the event was created [S][w3c]. Add the time between the last simulated moment and the press to `pressedAt`, capped at 50 ms. Do the same for the pitching meter. Keep the default of zero so the tests stay deterministic.
- **Player effect.** The same press gives the same result on any screen, and the feedback becomes trustworthy.
- **Verify.** Throttle to 30 and 60 fps, fire presses at a known time, and check the reported error agrees within 3 ms.

### 3. Answer very late swings (S, low risk)
- **Problem.** `swing()` ignores presses once the catcher has the ball [C]. Holding everything else fixed, a press 60 ms after the plate on Veteran or Legend, or 80 ms on Rookie, produced no swing at all, only a take [M]. This is the clearest miss a player can make, and the game says nothing. Clicks just after the pitch can also skip the result once 0.4 s has passed [C].
- **Change.** For 350 ms after the catch, accept the press as feedback only: play a late, off-balance swing and show "Way too late" with the time. The call stays a take. Ignore skip clicks for the first 0.7 s of a pitch result.
- **Player effect.** Every press gets an answer.
- **Verify.** Unit test: a press at +60, +100 and +250 ms gives a timing message and an unchanged count.

### 4. Calibrate timing, then adapt the window (M, medium risk)
- **Problem.** Results fall off a cliff with timing scatter. [M], 150 games each; aim scatter rises alongside, so this is not timing alone:

  | Timing scatter | Rookie avg / K | Veteran avg / K | Legend avg / K |
  |---|---|---|---|
  | 30 ms | .516 / 1% | .440 / 4% | .363 / 8% |
  | 45 ms | .398 / 8% | .264 / 24% | .203 / 35% |
  | 60 ms | .303 / 18% | .179 / 44% | .131 / 58% |

  Nobody knows which row the real player is in, and display or wireless-mouse delay adds a constant offset.
- **Change.** (a) Record `timingMs` for each swing on the device only. (b) Offer ten practice pitches, then store the median error as a personal offset, limited to 60 ms. (c) Add an opt-in "Adaptive" level: after every 12 swings, multiply `window` by 1.06 if whiffs exceed 30%, or 0.95 if they fall under 8%, clamped to 0.8 to 1.3. Tell the player when it moves, and never move it during an at-bat.
- **Evidence.** The leading game has ten hitting levels plus a dynamic option that guides recommend to newcomers [S][os-diff][S][tf-settings]. Research is mixed: one review found no approach clearly better than fixed levels [S][mdpi]. Hence opt-in.
- **Verify.** Scripted users with 30, 45 and 60 ms scatter should settle between .250 and .380.

### 5. Give the CPU pitcher real waste pitches (S, low risk)
- **Problem.** 60% of pitches are in the zone against about 51% in MLB, and the user walks 3.4% of the time. Taking a pitch is rarely worth it.
- **Change.** `waste` to .70 / .36 / .60 in `cpu.js`. On Legend this gave 46.5% in the zone and 10% walks [M], which is the ceiling, so use about .66 / .32 / .55 there. Later, start chase pitches on the same path as strikes for the first 40% of flight.
- **Player effect.** Reading the pitch becomes a skill, and walks become a way to win.
- **Verify.** Zone rate 50 to 55% on Veteran, walks 6 to 9%.

### 6. Make "Perfect" pay, and explain it when it doesn't (S, low risk)
- **Problem.** Near-perfect swings (8 ms, 1 inch scatter) become hits 59% of the time on Veteran; 27% of the outs are caught liners and 43% fly balls [M]. Players of the leading game read "Perfect" as a promised hit and ask for clearer feedback [S][os-perfect]. Older versions drew complaints that feedback contradicted results [S][os-18].
- **Change.** Base the label on timing and aim only, and report the outcome apart: "Perfect, 104 mph, robbed by CF". For quality above 0.9, narrow launch noise to 8 and centre it on 18 degrees, so perfect swings earn 65 to 70% hits. Give a perfect out its own crowd reaction.
- **Verify.** Hit rate by label must rise in order: Way off, Early or Late, Good, Perfect.

### 7. Let the CPU hitter miss instead of watch (S, medium risk)
- **Problem.** 58% of CPU strikeouts are looking, and whiffs are 13.9% [M]. Finishing a batter rarely shows a swing and miss. On Legend the CPU hits .376 with 9.5% strikeouts [M], so difficulty comes from unavoidable contact.
- **Change.** Raise the two-strike bonus to .27 together with CPU `place` up 10 to 15% and an extra 0.2 on breaking balls below the zone. On Legend, make the CPU harder through discipline (`chase` .55) and return `timing` and `place` to near Veteran values. Untested together.
- **Verify.** Veteran CPU: whiffs 20 to 25%, strikeouts 18 to 23%, under 35% of them looking. Legend CPU average .280 to .310.

### 8. Move the timing card off the impact (S, low risk)
- **Problem.** Screenshots at contact show the "Perfect" card at bottom centre, over the plate and touching the sparks on a low pitch [M]. It competes with the moment it describes, and it hides home plate.
- **Change.** Show the one-word verdict within 60 ms beside the exit-speed panel, on the side away from the batter. Bring in the bar and the aim note 350 ms later. Keep words and position as well as colour.
- **Verify.** Screenshots at contact for low, high, inside and outside pitches with both batting hands: no overlap with ball, bat or circle.

### 9. Make sound tell the story (M, low risk)
- **Problem.** The crack scales with quality, but the crowd is filtered noise that only swells after events [C].
- **Change.** Drop the crowd bed 30% during the windup on full counts and two-out rallies. After solid contact, let the crowd rise with hang time and either burst or sink at the outcome. Give four clearly different contacts: thin tick, dull thud, clean crack, and a deep crack with a stadium echo above 100 mph. Add a catcher's mitt pop that grows with speed, a real miss sound, and separate volume controls for crowd and effects.
- **Evidence.** An analysis of player comments found hit stop, sound coherence and camera control most tied to impact feel, and that one weak part can undermine the rest [S][lin].
- **Verify.** Blind test: a listener sorts four recorded contacts by quality.

### 10. Set a budget for impact effects (S, low risk)
- **Problem.** Flash, ring, sparks, hit-stop, camera kick, bat trail, hot ball trail and card can all fire at once.
- **Evidence.** In a study of 3,018 players, both no effects and extreme effects lowered play time, experience and performance against medium and high [S][kao].
- **Change.** Three tiers. Weak: sound and card only. Good: add trail and 30 ms freeze. Perfect: everything, 90 to 130 ms freeze. Aim for Perfect on 5 to 10% of swings. Timings are [J].
- **Verify.** Count effects per tier over a scripted game; no more than one full celebration per inning on average.

### 11. Replay the big moments (M, medium risk)
- **Opportunity.** The game is seeded and steps at a fixed rate, and a test confirms identical replays [C], so a replay needs only positions.
- **Change.** Keep the last 12 s of ball and player positions. After homers, walk-offs and perfect contact, show 3 to 4 s from a low angle near first base, quarter speed through contact, with exit speed on screen. Any key skips; an option turns it off.
- **Verify.** Memory under 2 MB, no frame over 20 ms when it starts, skip works on the first press.

### 12. Trim dead time (S, low risk)
- **Problem.** A game takes about 10.5 minutes for roughly 92 pitches, near 6.9 s per pitch. Only 11% is the ball in flight to the plate; waiting before pitches is 26% and results 20% [M].
- **Change.** `CPU_WAIT` 1.5 to 1.1 s, plain ball and strike results 1.2 to 0.85 s, first windup of an at-bat unchanged. Keep missed-swing results at 1.2 s so the feedback can be read. Add a "Quick pace" toggle.
- **Verify.** Under 6 s per pitch, and the return throw still finishes.

### 13. Teach by doing (M, low risk)
- **Problem.** The rules sit behind "How to play", plus a hint strip for the first pitches [C].
- **Change.** A 60 to 90 s first-run lesson with the rookie guide: three pitches timing only (aim fully assisted), three aim only (slow), three together, then two to throw. Skippable and repeatable from the title. Combine with item 4's calibration.
- **Evidence.** Guides for the leading game steer beginners to timing-only hitting, and its newest game added a middle option where the player picks one of nine areas [S][tf-settings][S][os-26].
- **Verify.** A first-time player makes contact within five pitches.

### 14. Fade the guide as the player improves (S, low risk)
- **Problem.** On Rookie the exact crossing point shows from 30% of the flight [C], so the player follows a cross and never reads the ball. The next level removes the timing ring at the same time as it gets faster.
- **Change.** After three good swings running, show the cross 10% of flight later, down to 75%; one whiff steps it back. Add a colour hint for pitch type at release as a separate aid.
- **Evidence.** Hiding part of the flight in training is linked to better anticipation in cricket and baseball studies [S][occlusion].
- **Verify.** Compare averages in the first ten Veteran at-bats with and without fading.

### 15. More than four pitches (M, medium risk)
- **Problem.** Both pitchers throw the same four, and only one pitcher per team ever appears [C].
- **Change.** Give each pitcher three to five from fastball, sinker, cutter, slider, sweeper, curveball, changeup and splitter. MLB's 2025 mix was 31.8% four-seam, 15.4% sinker, 14.3% slider, 10.3% changeup, 7.6% sweeper, 7.5% cutter and 6.7% curveball [S][nbc]. Reward sequence: a changeup after two fastballs already shifts CPU timing [C], so show it ("Fooled: 11 mph slower").
- **Verify.** Each new type stays within .040 of the others in CPU average allowed when mixed.

### 16. Slower break from the box (S, low risk)
- **Problem.** A runner of speed 60 reaches first in about 3.9 s, against a league average near 4.3, because runners accelerate at 34 ft/s² after 0.3 s [M][C].
- **Change.** Runner acceleration 20 and start delay 0.4 s; fielders unchanged.
- **Tested effect.** Averages did not move (.366 to .367), triples fell from 2.5% to 0.6% of hits, and double plays rose from 0.88 to 1.17 per nine innings [M]. Worth doing for the close plays, not as a balance fix. Try acceleration 24 if triples are too rare.
- **Verify.** Speed 60 reaches first in 4.2 to 4.4 s.

### 17. Accessibility options (S to M, low risk)
- **Problem.** Reduced motion follows the operating system only; there is no in-game control for shake, flashes, text size, volume or keys [C]. At 1280 x 720 some labels are 10.5 to 13.3 px [M].
- **Change.** Sliders for shake and flashes (0 to 100%), text size (100, 125, 150%), high-contrast ball and zone, key remapping, and a game-speed setting of 70 to 100% for pitches. After a pause during a pitch, count down 3-2-1. Pause when the window loses focus.
- **Evidence.** Xbox guidance advises options to turn off camera shake, and text that can grow to 200% [S][xag-hist][S][xag-101].
- **Verify.** No text under 14 px at 1280 x 720; full game playable by keyboard with effects at 0.

### 18. Performance guard-rails (S, low risk)
- **Now.** About 110 to 120 draw calls and 136,000 triangles at the plate, 50 to 60 calls in play, before the visual rework [M]. A forum rule of thumb is under 100 calls and 100,000 vertices [S][three]. Real integrated graphics were not measured.
- **Change.** Hold the rework to 150 calls and 250,000 triangles. Test each with a hidden frame-time overlay. Let automatic quality recover one step after 20 s of fast frames, since it only steps down today [C].
- **Verify.** 95th-percentile frame under 18 ms on an integrated-graphics laptop.

### 19. Small baseball truths (M, low risk)
- No hit batters, wild pitches or dropped third strikes, and errors are only 0.2% of balls in play [M][C]. Add errors at about 1.5% (more on hard-hit balls and long throws) first, then hit batters from pitches more than 2 ft inside, then wild pitches with a runner on. Rates are [J].
- **Verify.** Box-score totals still pass the invariants tests.

## Needs the player's decision

New modes or a change to the approved scope. Ordered by value for effort [J].

| | What | Why it fits | Effort | Risk |
|---|---|---|---|---|
| A | **Daily challenge and moments.** One seeded situation a day ("down two, bases loaded, ninth") plus 20 fixed ones with one to three stars | Shows off the duel in two minutes; seeds already exist | M | Low |
| B | **Batting practice and home run derby** | Practice for timing, uses finished parts, hosts items 4 and 13 | M | Low |
| C | **Bullpen.** Two relievers per team, swapped from the pause menu when energy is low | Fatigue already exists with nothing to decide. Real starters average 5.3 innings [S][br-stats], so reach the pen by the third inning here | M | Medium: balance |
| D | **Ball and strike challenges.** Give the umpire small errors on the edges and each side two challenges | Fresh tension on taken pitches. In MLB's 2026 debut 54% of 10,557 challenges were won, 4.35 a game [S][abs]. Calls are perfect today, so errors must come first | M | Medium: can feel unfair; make optional |
| E | **Stealing.** One key sends the runner; the pitcher can check him | 0.71 steals per team per game in 2025 [S][ap], success near 79% [S][fg-steal]. Rare in three innings unless CPU pitchers are slow to the plate | M | Medium |
| F | **More teams and short season.** Six to eight fictional clubs, ten games and a playoff, saved in the browser | Main reason to return; needs C first | L | Medium: balance and saves |
| G | **Manual fielding.** Start with one timed throw on close plays | Reviewers call fielding "boring at times" even in the leading game [S][kotaku]. Risky effort for little gain; keep automatic as the default | L | High |

Suggested order: B, A, C, F.

## How it was measured

- Balance: `season()`-style runs of 150 to 400 seeded games per row on a copy of the working tree, with extra counters for swings, zone, contact type and time per phase.
- Pictures: headless Chromium with software rendering at 1100 x 619 and 1280 x 720, stepping the game by hand to exact moments.
- Not done: play by a real person, listening to audio, real graphics hardware, phones, or browsers other than Chromium.

## Open questions

- What is a real player's timing scatter and offset? Item 4 answers it, and most difficulty numbers depend on it.
- League averages for exit speed, hard-hit rate, barrel rate, strikeouts looking and pitches per plate appearance could not be confirmed. Ours: 90.9 mph, 38%, 6.9%, 61%, 3.2 (user, Veteran) [M].
- The best freeze length at contact. A 2024 study reported a comfort limit, but its figure could not be confirmed.

[ap]: https://www.nbcsportsbayarea.com/mlb/mlb-pitchers-fastball-velocity-record-2026/1967446/?amp=1
[espn]: https://africa.espn.com/mlb/story/_/id/45524592/2025-mlb-surprising-stats-aaron-judge-paul-skenes-shohei-ohtani-cal-raleigh-pete-crow-armstrong
[statmuse]: https://www.statmuse.com/mlb/ask/league-average-era-2025
[savant]: https://baseballsavant.mlb.com/league?season=2025
[rotoballer]: https://www.rotoballer.com/?p=1548557
[tht]: https://tht.fangraphs.com/groundballs-flyballs-and-line-drives/
[fg-la]: https://fantasy.fangraphs.com/anglebbtypes/
[bref]: https://www.baseball-reference.com/leagues/majors/2025-pitches-batting.shtml
[fg-home]: https://fantasy.fangraphs.com/minors-to-the-majors-home-to-first-time-analysis
[sprint]: https://www.mlb.com/glossary/statcast/sprint-speed
[rotowire]: https://www.rotowire.com/baseball/article/mlb-pitch-speed-and-usage-2002-to-2025-94262
[nbc]: https://www.nbcsports.com/mlb/news/masters-of-deception-parker-messick-nick-martinez-and-others-are-leading-the-changeup-renaissance
[chrome]: https://developer.chrome.com/blog/aligning-input-events
[w3c]: https://www.w3.org/TR/2025/WD-event-timing-20250305/
[os-diff]: https://www.operationsports.com/all-mlb-the-show-26-difficulty-settings-explained
[tf-settings]: https://twinfinite.net/guides/mlb-the-show-2024-best-hitting-settings/
[os-26]: https://www.operationsports.com/tips-for-hitting-online-in-mlb-the-show-26
[os-perfect]: https://www.operationsports.com/mlb-the-show-26-will-likely-not-eliminate-perfect-perfect-outs-and-here-is-why-that-is-ok/
[os-18]: https://www.operationsports.com/is-online-hitting-in-mlb-the-show-18-broken-or-merely-experiencing-growing-pains
[mdpi]: https://www.mdpi.com/2813-2084/3/2/12
[lin]: https://arxiv.org/abs/2208.06155
[kao]: https://improbable.com/tag/rpg/
[occlusion]: https://link.springer.com/article/10.1007/s40279-024-02073-6
[xag-hist]: https://learn.microsoft.com/ar-sa/xbox/accessibility/xag-version-history
[xag-101]: https://devdocs.xbox.com/build/game-principles/accessibility/xag-deep-dives/xag-101-text-display.md
[three]: https://discourse.threejs.org/t/bad-performance-when-loading-more-than-3500-meshes-into-the-scene/63960/4
[br-stats]: https://bleacherreport.com/articles/25204761-7-stats-explain-mlb-2025
[abs]: https://www.news4jax.com/sports/2026/10/02/robot-umpires-flip-54-of-challenged-calls-in-abs-debut-as-teams-learn-to-time-appeals/
[fg-steal]: https://blogs.fangraphs.com/the-steals-will-continue-until-success-rates-decline
[kotaku]: https://kotaku.com/mlb-the-show-26-review-baseball-video-game-ps5-switch-xbox-2000681551
