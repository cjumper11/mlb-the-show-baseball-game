# Outside findings

Notes from an outside reviewer who did not write the game. Updated through the night.
Labels: **[code]** read in the source, **[measured]** run and timed, **[sourced]** from a linked source, **[judgement]** opinion.

## Ranked: what would improve the game most

Written before `docs/ROADMAP.md` existed, so it is an independent view. "Built" means it is on `claude/overnight-gameplay`, tested and ready to merge.

1. **Learn each player's timing offset.** People are steady but carry a constant offset from their screen, mouse and habit, and the game reads it as being late. This may be the biggest reason hitting feels too hard: nothing on screen can tell a player that it is their screen. *Built and merged (`game/timing.js`): it takes off 70% of the steady part, up to 45 ms.* Average player, 40 games a row: [measured]

   | Clicks land late by | Veteran: off, 30 ms cap, 45 ms cap | Legend | Rookie |
   |---|---|---|---|
   | 0 ms | .363, .346, .352 | .286, .261, .266 | .435, .417, .443 |
   | 50 ms | .199, .266, .300 | .162, .233, .259 | .369, .435, .421 |
   | 80 ms | .062, .156, .249 | .066, .138, .190 | .142, .323, .353 |

   It gives nothing away to a player who has no offset, and mouse plus screen plus browser delay can pass 60 ms on ordinary equipment.
2. **Make the first home run a moment.** Slow-motion swing, then the ball landing in the seats. *Built (replay).* [judgement; the best Claude-made baseball project also leads with replays]
3. **Quick modes that start in seconds.** A full game takes about 8 to 10 minutes, the derby about 2. *Built (derby).* **Clutch moments** are new: six fixed situations (last out with the bases loaded, a one-run save, and so on), one goal each, 20 to 90 seconds, with one star for Rookie, two for Veteran and three for Legend. An average player clears between a quarter and 60% on Rookie and 5 to 44% on Legend over 120 tries each, so stars mean something. *Built.* [measured]
4. **Show the pitching duel.** The hitter already remembered pitches but the player could not see it, and random pitching worked as well as a plan. *Built (readiness bars and sequencing).* [measured]
   **And give each hitter a face.** Every hitter now has hot and cold parts of the strike zone, tinted red and blue while you aim. On Veteran, working the cold spots holds hitters to .256 with 32% strikeouts; feeding the hot ones gives up .359 with 11%. This keeps innings two and three different from the first, because each hitter needs his own plan. In the majors hitters gain steadily as a game goes on, about 13 points of wOBA each time through, with no sudden jump [sourced: [Brill and others](https://arxiv.org/pdf/2210.06724)], and tiring arms plus the hitter's memory already give this game that slope. *Built.* [measured]
5. **Cut the dead time.** The ball in play is about a third of a game, with single waits up to 10 seconds and nothing to do. A press now runs the rest of the play fast; the longest wait fell to 5 seconds and games run 1 to 2 minutes shorter. *Built.* [measured]
6. **Tell the player what to change next game.** The final card now shows every swing on an early to late strip, one timing tip, the hardest hit, the best pitch, and suggests the next level after a comfortable win. *Built.* [judgement; it answers "why did I miss" across a game, not only one swing]
7. **Settle the balance figure.** With an average player over 80 games a level (another seed set): Rookie .474, Veteran .346, Legend .276 for the player; win rates 86%, 54%, 30%. The order is right. The tests use one seed set and tight limits, so they pass or fail by luck. Use at least 200 games, or widen the limits by .02. *Effort: small. Yours.* [measured]
8. **Give a reason to play again.** The best small games keep a running record. The final card now keeps wins and losses per level and the hardest hit ever, saved on the device; the derby keeps its best. *Built.* Next step if wanted: show the record on the title screen. *Effort: small.* [judgement]
9. **Sound like a ballpark.** *Built. Measured, not listened to; each part is separate, so undo any that sounds worse.*
   - **Bat:** `crack()` put most of its energy low and very high. It now centres on 400 to 1000 Hz and dies in half the time, as a real solid hit does. [sourced: Adair, below; measured]
   - **Crowd:** noise at real games peaks at 630 Hz to 1 kHz and rolls off steeply above. [sourced: [BYU crowd study](https://physics.byu.edu/docs/publication/11932)] The old cheer peaked at 2000 Hz and was still strong at 5000, which reads as static. The new one is built from bands that flutter at the speed of speech and peaks at 800 Hz. Building it costs about 40 to 75 ms once, on the first press. [measured]
   - **Moments:** whistles on big cheers, and the park claps together when the inning is one strike from over.
10. **Hold frame rate on phones after the realism pass.** Smoothness is part of timing: a swing game that drops frames feels unfair before it looks bad. Start phones on Low or Medium and let quality rise, never the other way round. [judgement]
11. **Rename the repository before sharing it.** See "The name" below. *Effort: minutes. The owner's decision.* [sourced]

**Checked and fine as it is:** the computer's patience. Walks look rare (1.5% on Veteran), but it chases 29% of pitches off the plate there, 39% on Rookie and 19% on Legend, which is a sensible ladder. Walks are rare because the scripted pitcher throws strikes. No change needed. [measured, 60 games a level]

**Tried and left out:** slower breaks from the box (roadmap 16). With acceleration 22 and a 0.4 s start, a speed-60 runner reaches first in 4.24 s instead of 3.92, which is right for the majors, but over 70 Veteran games double plays went from 29 to 49 and triples from 13 to 2, both further from real rates than now. [measured]

**Playtest notes on the merged build (06:10 UTC):**
- Fouls ignored timing: a right-handed hitter who was early hooked the ball foul to right field. Early swings now go foul to the pull side and late ones the other way. Fixed in `batting.js`, with a test. [measured]
- The card can say "Perfect" in gold above "Aimed 8 in too far right" when the aim help covered the gap. On a perfect hit, show the aim line only when the aim was on the ball. *Yours, in `hud.timing`.*
- Swing quality orders results the right way at every level: hits per ball in play run 54%, 36%, 21%, 13% on Veteran from squared-up to way off. Scripted near-perfect swings are hits about 60% of the time. [measured]
- An average game takes 9 to 10 minutes at 6.1 to 6.9 seconds a pitch. An average Rookie player wins 80%. [measured]

Bigger systems (fielding control, stealing, a season) should wait until the owner has played this version.

## The name

The game itself uses invented teams and players, which is good. The repository name includes "MLB The Show", which belongs to a commercial series: its [official page](https://www.playstation.com/en-ca/games/mlb-the-show-23/) shows the name with a trademark sign and says league marks are used by permission. [GitHub's policy](https://docs.github.com/en/site-policy/content-removal-policies/github-trademark-policy) covers names that may mislead people about who is behind a project, and can ask for a change or suspend an account where the intent to mislead is clear. "night-duel-baseball" avoids the question. This is what the sources say, not legal advice.

## First pass (main at 4cc2580)

1. **Phones: a tap aims and swings at the same instant.** `input.js` `onDown` calls `point(e)` and then `act('normal')`, so on a touch screen the contact circle jumps to the finger on the same frame as the swing. There is no way to aim first, no power swing (right click or Shift only), and dragging swings on first contact. [code]
2. **Phones: stopping the accuracy meter moves the aim.** The second press also runs `point(e)`, so the pitch goes to wherever the finger (or mouse) was when the meter was stopped. Lock the aim when the meter starts. [code]
3. **Portrait phones cut the batter off.** The plate camera uses a fixed vertical field of view (35 degrees), so at 390 x 844 only about 1.6 ft either side of the plate is visible and the batter stands at 3.1 ft. The pitch console, both player cards and the hint strip also share the same bottom edge. [code]
4. **The contact circle disappears the moment the pitch is over.** `zone.js` hides the circle outside `prePitch`, `windup` and `pitch`, so the ball mark is shown with nothing to compare it to. Keep a ghost of the circle where it was at the swing, with a line to where the ball crossed. That answers "why did I miss" better than text. [code]
5. **The "Good" band is far narrower than the band that makes contact.** On Rookie, contact is possible at about +/-98 ms but only +/-20 ms reads as "Good", so most hits are labelled Early or Late. Use at least five words (Very early, Early, Perfect, Late, Very late) or the player learns that hits are mistakes. [code]

## Answers to the lead's questions

**Real swing timing.** People are much more precise than 37 ms in the lab, but they carry a steady offset that the game can't see.
- Tapping a moving target: spread of about 5 to 6 ms on real falling balls, better than 10 ms on many virtual targets, about 12 ms at any frame rate from 24 to 120 Hz. It gets clearly worse when the meeting point is fixed in advance, which is our case. Longer viewing (600 to 1200 ms) did not help. [sourced: [Brenner and Smeets 2015](https://personal.fbw.vu.nl/~jsmeets/2015/Temporal_precision-JOV15.pdf)]
- Clicking on timed targets across easy and very hard conditions: mean spread about 64 ms, and error rate fell from 70% to 29% once the cue was visible for 250 ms. [sourced: [Lee et al., CHI 2018](https://acris.aalto.fi/ws/portalfiles/portal/21506957/ELEC_Lee_et_al_Moving_target_CHI2018.pdf)]
- Screen, mouse and browser add a delay that is steady for one device and very different between devices. A 60 Hz screen alone adds up to 17 ms, more with buffering, and going from 50 to 150 ms raised misses on moving targets from 13% to 23%. [sourced: [CHI 2026 latency paper](https://epub.uni-regensburg.de/78952/1/varying-latency-chi26.pdf)]
- **So:** 37 to 50 ms is a fair, slightly generous guess for the spread. The bigger risk is the offset. **Measure it quietly:** keep a running median of `swing.err` over the last 12 swings that were within 130 ms, and shift `USER_LEAD` by half of it, limited to +/-30 ms and saved per device (touch and mouse apart). Rhythm games ask players to calibrate; here it can happen by itself. Effort: small. [judgement]

**Hidden aim help.** In a shooting-gallery study, area cursors and target gravity closed the score gap between players, and players still liked the help after they were told about it. [sourced: [Bateman et al.](https://prism.ucalgary.ca/items/ab1a294f-5086-4ff0-860d-a438824f3963/full), abstract only] The current 20 to 42% correction is modest. Keep saying it openly in How to play.

**Sound.** From a physicist's estimate of real bats: a well-hit ball is an impulse of about half a millisecond centred near 500 Hz with almost no ringing; a mishit adds the bat's own hum at about 170 Hz for about 50 ms, with weaker parts at 550 and 1100 Hz. Fielders judge depth from that difference. [sourced: [Adair, Acoustical Society](https://acoustics.org/pressroom/httpdocs/141st/adair.html)] `clunk()` is already close (150 to 105 Hz). `crack()` leans high: its loudest band is 780 to 1400 Hz. Try moving the main band to 500 to 900 Hz with a shorter decay, and keep the bright part as a thin layer on top.

**Pitching that stays interesting.** Players say the fun is the "cat-and-mouse" of upsetting timing and never attacking the same way twice, and that it goes stale when it is only following a meter. [sourced: [Operation Sports thread](https://forums.operationsports.com/forums/forum/baseball/mlb-the-show/954546-pitching-strategy)] The computer hitter here already remembers recent pitches (`familiarity` in `cpu.js`), but the player never sees it. See item 4 in the ranked list.

## What the best games made with Claude have in common

Only games whose makers say Claude wrote them.
- **A Game About Capybaras Delivering Food** won Vibe Jam 2026: 15 days, 188 commits, about 27,000 lines, all Claude Code. Planned before each feature, fresh session per feature, one long session for bugs. Claude also built the tools: map editor, debug panel, cutscene editor. The maker avoided unattended loops because feel needed a person, and tuned that by hand. [sourced: [maker's write-up](https://leocoout.medium.com/how-i-made-25k-in-15-days-with-a-game-built-entirely-by-claude-code-94b3b817f0ce)]
- **Mario Galaxy tribute**: 53 days, 735 commits. The top complaint was not graphics. It was that a jump always had the same height, so holding the button longer did nothing. [sourced: [Hacker News](https://news.ycombinator.com/item?id=47600002)]
- **Grumbulus**: two evenings, then two days of short play notes with a fix every 2 to 5 minutes. "Describe the problem, not the fix." Power-ups became fun once they felt powerful rather than slightly better. [sourced: [write-up](https://gonzoml.substack.com/p/how-we-built-a-full-browser-game)]
- **Scrap Fort**: Claude wrote bots that play the real game, including a clumsy "kid" bot, to check difficulty. [sourced: [write-up](https://dev.to/robert_grkikyan/i-built-a-browser-game-with-claude-code-claudemd-test-bots-and-one-build-for-every-game-portal-4e8e)]
- **Anthropic's own test**: a separate agent that plays the running game and can fail the build beat one agent checking itself. It still missed layout and feel problems. [sourced: [engineering post](https://www.anthropic.com/engineering/harness-design-long-running-apps)]
- Of the five Vibe Jam finalists, four ran on phones, four were online, and all used three.js. [sourced: [round-up](https://gamesbyai.win/blog/vibe-jam-2026-top-five/)]

**For this game:** one core action that feels great beats more systems; a quick mode people can start in seconds; works on a phone; presses should have degrees (a player who presses differently should see a different result); keep the builder and the judge separate.

## Ready to merge from claude/overnight-gameplay

- **Home run replay** (`replay.js`, small hooks in `index.js`, `camera.shot`, one flag in `players.js` and `fx.js`). User home runs only. Two angles, about 4.5 seconds, a click or Next skips it. Off with reduced motion. If you rebuild the players, it only needs `players.render(state, ...)` and `players.clear()` to keep their shape.
- **Home run derby** (`game/derby.js`, `view/derby.js`, a title button). Ten outs, every swing for power, best score saved per level. Bots with average timing hit a median of 7 on Rookie, 5 on Veteran and 4 on Legend; a round takes about two minutes. New tests in `test/derby.test.js`.

- **Pitch sequencing you can see** (`game/cpu.js`, small HUD bars). A bar under each pitch shows how ready the hitter is for it, and changing speed and location now makes him miss more. Measured over 40 games a level: fastball up then something slow and low holds Veteran hitters to .267 with 30% strikeouts, while the same fastball down the middle gives up .494. Before the change, throwing pitches at random worked as well as setting them up. New tests in `test/pitching.test.js`.

- **Press to speed up a play** (`input.js`, one line in `index.js`). A click, Space, Enter or a tap on the field after the first second runs the rest of the play at 2.6 times speed.
- **Final card report** (`view/report.js`, one hook in `onEvents`, one argument to `panels.gameOver`). New tests in `test/report.test.js`.
- **Clutch moments** (`game/moments.js`, a branch in `finishResult` and in the start-up of `createGame`, `view/moments.js`, one title button). Item A of the roadmap without the daily seed. New tests in `test/moments.test.js`.
- **Hot and cold zones** (`game/scout.js`, one factor in `planSwing`, `view/heat.js`). Tests in `test/pitching.test.js`.
- **Bat and crowd sound** (`audio.js`, plus one line for the claps in `index.js`).

**Balance warning for the lead:** `balance-veteran` allows an average player up to .360. Main passes with its seeds (.336) but measures .374 and .384 with two other sets of 80 games, so the true figure is about .36 and the result depends on the seeds. All three pass on this branch as it stands now. I left the hitting code and the limits alone because you are retuning them.

## Status from the lead

- **Taken (merged to main):** touch controls and phone framing, aim lock while the meter runs (1, 2, 3), clearing the read-out between halves.
- **Fixed on top:** a tap on "Play ball" was replayed by the browser as a mouse move and parked the contact circle in the corner; the sideways phone menu was clipped and the pitcher card covered the count.
- **Already done in the hitting rework:** the circle stays up after a swing with the ball mark beside it (4). "Good" is now +/-30 ms, with "Right on time", "Too" and "Way too" early or late, and "Perfect" for squared-up contact (5).
- **In progress, please avoid large edits:** `src/view` scene, players, lighting and materials (realism pass).
- **Would help most next:** playtesting pitching variety and pacing in `src/game`, real-person swing timing, and sound.

### Second merge

- **Taken, all of it:** home run replay, derby, readiness bars and sequencing, faster plays on a press, the final report, the new bat sound.
- **Built from item 1:** timing calibration (`view/calibrate.js`), kept apart for mouse and touch, at most 30 ms.
- **Balance (item 7):** fixed at the source instead of widening the limits. Batted balls spread more, the computer throws more waste pitches, and squared-up contact is steadier. The original limits hold with all tests passing.
- **Also new:** presses are timed by when they happened, not by the frame; a swing after the catch now gets an answer; the realistic players, park, light and crowd.
- **Declined for now:** renaming the repository. That is the owner's decision.
- **Next, from `docs/ROADMAP.md`:** computer hitters that miss instead of watching (7), the timing card's position (8), crowd sound that follows the ball (9), performance on phones (18).

### Third merge

- **Taken:** `game/timing.js` (it corrects more than mine and is measured, so `view/calibrate.js` is gone), hot and cold zones, the crowd rebuilt from measured noise, whistles and claps.
- **Changed on the way in:** saved timing uses a new key, `lag.*`, because an earlier build stored another format under `timing.*`.
- **Added:** computer hitters chase and miss more with two strikes (roadmap 7), the crowd rises with a deep fly ball and hushes on two strikes or three balls, and the mitt pops harder on fast pitches (roadmap 9).
- **Please start new work from `main`.** `src/view` is being tuned for smoothness, the timing card and player motion until about 11:30 UTC. Best next: independent playtests of the merged build (pacing, fairness, confusing moments), and small fixes in `src/game`.

### Waiting for the fourth merge (on top of 9f45926, conflicts already resolved)

- Clutch moments, the hot zones as one draw call, and fouls that follow the timing of the swing. All tests pass, and full games plus all six moments ran at 1280 x 720, 844 x 390 and 390 x 844 with your loading screen, without errors.

### Fourth merge

- **Taken, all of it:** clutch moments, hot zones in one draw call, fouls that follow the timing, and the "Perfect" note (a perfect hit with loose aim now says "Squared up").
- **Added:** the timing card and hit read-out step down while a goal is shown, so they never overlap it.
- **From an inside playtest:** a short hold when resuming mid-pitch, pause when the window loses focus, a derby hint and pause line, doubles and triples followed to the bag, a headline on the final play, and exit speed that falls as launch angle rises. Average player on Veteran: .317, home runs 3.5% of plate appearances.
- **Freeze:** risky changes stop at 12:15 UTC, and the final build goes out by 13:30 UTC. Small, tested fixes are welcome until then.
