# FLOW 0.10.0: critical review

2026-12-04. Everything here is a **proposal** unless it says otherwise. Based on the owner's run logs in `build/FLOW-win32-x64/runs` (16 files; three long enough to judge), the rules in the code, and fresh screenshots of the zones, two bosses and HUNT. Feel and sound were not judged.

## What the runs say

| Run | Length | Reorganizations (duplicates fused) | Lost | New DNA | Boss |
|---|---|---|---|---|---|
| 14:26 | 11.3 min | 3, 9, 6 | 69 | 2 | never came |
| 15:38 | 8.4 min | 3, 9, 7, 6, 5 | 53 | 1 | never came |
| 16:09 | 3.5 min | 3, 22, 21 | 19 | 1 | never came |

All three ended with no duplicates alive. They were played on earlier builds, before entries 106–113 (the first two also before the prey and zone changes of 104).

## Problems, biggest first

1. **The best content is never reached.** The boss comes after 30 minutes or with 6 DNA entries. The runs lasted 3–11 minutes with 1–2 entries. So the three bosses were never met in a logged run, and hybrids (2–3 exact ingredients) are very unlikely. The stage's target is 10 minutes.
2. **Every cycle is the same.** Grow, fill the meter, hold. In the 8-minute run, reorganizations 2 to 5 each took about 80–135 seconds and did not change what you do. There is no ending, so a run stops when you get wiped or bored.
3. **Reorganizing is not a decision.** The squared score has no use any more (no goal, not shown). Fusing more mostly shrinks the world, and new enemies are sized to you again. The logs show fusing at 5–9 duplicates of a possible 100.
4. **You cannot do much for your group.** It follows; hunters eat it. One short run lost 65 duplicates during 4.4 seconds in toxic water. Once alone you are safe from hunters, so being wiped is sad but not tense.
5. **Toxic water has no reason to exist for the player.** 4 seconds there in the 8-minute run. It only costs.
6. **Too many rules for no text.** 15 mutations, infections, DNA, 6 hybrids, 3 zones, currents, antidotes, hunger and 3 bosses, taught by a short opening that covers four of them.
7. **Readability.** The dotted lines to strays cross the whole screen and look like a debug drawing. The main cell is hard to find in a fight (against the Bulwark it was covered by minions). Hunters have faces and character; the bosses are large soft discs without any, mostly outside the picture.
8. **HUNT looks like another game.** The shark and seabed are lovely, but your own fish is a thin green ribbon with less character than its enemies.
9. **The project's shape.** 113 log entries, nearly all for stages 1 and 2. The idea that makes FLOW special, pulling back from cell to nowhere, is still unplayed after HUNT.

## Revamps

**A. ORIGIN as a 12-minute story (do this first).** Pace by reorganizations, not by the clock:
- 1–2: light water, learning. 3: the current carries you into the dark. 4: toxic water. 5: the boss. Beating it is the ending and the pull-out into HUNT.
- Each act brings one new thing, and the run's boss leaves traces early (its colour in the water, a shadow passing under you, its song).
- After the ending: an "endless" choice for those who want it.

**B. Make the hold a gamble.** The group size at the fusion decides the gift: 5+ a small one, 12+ a strong one, 25+ a rare one (a hybrid straight away). Electrons already show "ready"; a second and third ring could show the next gift. Now waiting is tempting and dangerous.

**C. Movement as the group's verb, no new buttons.** Still: duplicates close into a ring that blocks bites. Fast: they sharpen into a spear that breaks through prey and small hunters. Turning hard: the tail whips round and throws enemies. The way you move becomes the way you fight, which is what FLOW is about.

**D. Fewer, louder mutations.** Keep the five or six you can recognise at a glance, make each change how the group moves or looks, and make every pair of them a hybrid. Retire the rest.

**E. Toxic water as a bargain.** The strongest mutations only grow there. Go in, grab one, get out before the infection spreads.

## Additions

- **The lineage picture.** At the end your whole run is drawn as one branching tree: every birth, loss, mutation and fusion, in your colours. The run log already records most of it. Saveable, shareable, no score.
- **A ghost of yourself.** Sometimes the remains of your last run's group drift by; gather them and they join you.
- **A witness.** One small creature that is in every stage at a new scale: a speck in ORIGIN, a fish in HUNT, a bird's shadow on the globe, a light in the galaxy, and the only other thing in ALONE.
- **Your colours carry on.** Looks only: your DNA sets the fish's markings, the forest's hue, the star's light. *(This softens the confirmed rule that nothing carries over into HUNT, so it needs the owner's decision.)*
- **A breathing world.** Every few minutes the whole water pulses: food blooms, hunters sleep, the music opens up. Rest makes danger worth something.
- **The zoom as a toy.** Scroll the wheel out for a moment to see the zone map as a living drop of water.

## Small fixes

- Music layers come at 1, 5, 15, 30 and 50 duplicates, but groups were mostly under 10: try 1, 3, 6, 12, 25.
- Shorten the lines to strays: a fading stub at your cell that points the way.
- A bright rim, or a pause in the crowd, so the main cell always reads.
- The microscope plays in full on each Play: after the first time, show a 3-second version.
- `OriginSim.ts` is over 3700 lines. Split out bosses and mutations before the next big change.

## Suggested order

1. **0.11:** A and the small fixes. ORIGIN gets a beginning, middle and end.
2. Two or three outside players, watched without help.
3. **0.12:** B and C together, since they give the middle its decisions.
4. Then leave ORIGIN alone and build BREATHE: short, calm, and a globe trial already exists on `breathe-globe-spike`. The whole zoom idea can be felt sooner.
