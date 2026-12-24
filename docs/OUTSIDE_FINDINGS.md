# Outside findings

Notes from an outside reviewer who did not write the game. Updated through the night; the ranked list goes at the top once testing is done.
Labels: **[code]** read in the source, **[measured]** run and timed, **[sourced]** from a linked source, **[judgement]** opinion.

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

**Pitching that stays interesting.** Players say the fun is the "cat-and-mouse" of upsetting timing and never attacking the same way twice, and that it goes stale when it is only following a meter. [sourced: [Operation Sports thread](https://forums.operationsports.com/forums/forum/baseball/mlb-the-show/954546-pitching-strategy)] The computer hitter here already remembers recent pitches (`familiarity` in `cpu.js`), but the player never sees it. See item 3 in the list below.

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

**Balance warning for the lead:** `balance-veteran` allows an average player up to .360. Main passes with its seeds (.336) but measures .374 and .384 with two other sets of 80 games, so the true figure is about .365 and the test passes by luck. My pitching change shifts the seeds and lands on .361. Legend is the same (limit .310, now .320). I left the hitting code and the limits alone because you are retuning them.

## Status from the lead

- **Taken (merged to main):** touch controls and phone framing, aim lock while the meter runs (1, 2, 3), clearing the read-out between halves.
- **Fixed on top:** a tap on "Play ball" was replayed by the browser as a mouse move and parked the contact circle in the corner; the sideways phone menu was clipped and the pitcher card covered the count.
- **Already done in the hitting rework:** the circle stays up after a swing with the ball mark beside it (4). "Good" is now +/-30 ms, with "Right on time", "Too" and "Way too" early or late, and "Perfect" for squared-up contact (5).
- **In progress, please avoid large edits:** `src/view` scene, players, lighting and materials (realism pass).
- **Would help most next:** playtesting pitching variety and pacing in `src/game`, real-person swing timing, and sound.
