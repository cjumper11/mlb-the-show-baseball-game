# Outside findings

Notes from an outside reviewer who did not write the game. Updated through the night; the ranked list goes at the top once testing is done.
Labels: **[code]** read in the source, **[measured]** run and timed, **[sourced]** from a linked source, **[judgement]** opinion.

## First pass (main at 4cc2580)

1. **Phones: a tap aims and swings at the same instant.** `input.js` `onDown` calls `point(e)` and then `act('normal')`, so on a touch screen the contact circle jumps to the finger on the same frame as the swing. There is no way to aim first, no power swing (right click or Shift only), and dragging swings on first contact. [code]
2. **Phones: stopping the accuracy meter moves the aim.** The second press also runs `point(e)`, so the pitch goes to wherever the finger (or mouse) was when the meter was stopped. Lock the aim when the meter starts. [code]
3. **Portrait phones cut the batter off.** The plate camera uses a fixed vertical field of view (35 degrees), so at 390 x 844 only about 1.6 ft either side of the plate is visible and the batter stands at 3.1 ft. The pitch console, both player cards and the hint strip also share the same bottom edge. [code]
4. **The contact circle disappears the moment the pitch is over.** `zone.js` hides the circle outside `prePitch`, `windup` and `pitch`, so the ball mark is shown with nothing to compare it to. Keep a ghost of the circle where it was at the swing, with a line to where the ball crossed. That answers "why did I miss" better than text. [code]
5. **The "Good" band is far narrower than the band that makes contact.** On Rookie, contact is possible at about +/-98 ms but only +/-20 ms reads as "Good", so most hits are labelled Early or Late. Use at least five words (Very early, Early, Perfect, Late, Very late) or the player learns that hits are mistakes. [code]
