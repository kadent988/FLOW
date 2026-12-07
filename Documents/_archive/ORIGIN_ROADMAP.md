# ORIGIN Roadmap

**Version 5.22** (2026-12-05). Bump the version whenever this roadmap changes, and add a line to the changelog at the bottom.

This is the plan for the next round of ORIGIN work. Each milestone is a separate branch and playtest. Labels:
- **Decided:** confirmed by the owner.
- **Proposal:** a suggestion to test or discuss.
- **Open:** needs a decision before or during the milestone.

**Starting point (ORIGIN 0.1, current `main`):** the full loop with hunger, prey, hunters, giants, carriers, antidotes, toxic cells, traps, procedural mutations, the boss and minions. The visual spike (GPU post-processing presets) lives on `pixi-origin`. The owner does not like the presets; they are replaced in milestone 6.

---

## Order and reasoning

| # | Milestone | Why here |
|---|---|---|
| 1 | Controls and group behaviour | Small changes that everything later depends on |
| 2 | The opening ("the haze") | Uses only systems that already exist, and teaches milestone 1's controls |
| 3 | Zones and currents | Changes where everything spawns; needed before mutations are balanced |
| 4 | Mutation system rework | Replaces the current procedural stat mutations |
| 5 | Reorganize payoff and kill feedback | Small, high-impact game feel |
| 6 | Visual upgrade (GPU) | Done after mutations settle, so mutant looks are only built once |
| 7 | Music driven by group size | Builds on the final systems |
| 8 | The boss as an event | Needs design discussion first |

---

## 1. Controls and group behaviour (ORIGIN 0.2)

**Status:** built on branch `origin-0.2-controls` (log entry 53), with the proposals below as written. Waiting for the owner's playtest.

**Decided**
- **Hold left click to reorganize.** A short click **gathers the group**: wandering duplicates return to the main cell.
- **Hunters only hunt you while you have duplicates** (owner, 2026-12-03; was "fewer than 3").
- **Idle foraging:** when the player is still, duplicates seek out food that is close by, then return.

**Proposal**
- The hold takes about 0.6 s, with a visible charge on the main cell (the group draws in), so a gather click never triggers a reorganize by accident.
- Gathering has a short cooldown, so it can't be spammed to escape every threat.
- *(As built, proposals)* the hold charge also shows on the electrons (they tighten and spin faster). Holding before the group is ready draws it in only a little (35%) and relaxes on release. A press gathers at once, so holding also gathers. The cooldown is 4 s and only starts when the click called someone back; it also frees duplicates lured by a trap. Boss minions still hunt small groups. Idle foraging starts after 0.6 s nearly still and reaches 320 units, one duplicate per bit of food, nutrients only (not prey).

## 2. The opening (ORIGIN 0.3)

**Status:** built on branch `origin-0.3-opening` (log entries 56–59); revised with the owner three times and approved (2026-12-03).

**Decided (owner, revised 2026-12-03):** a short, staged opening that teaches the game, with no text anywhere, in a **fog of war** (not a haze).
1. You are a **blank white cell**; the camera does not move. **One food** appears out in the fog.
2. **One prey** appears. Absorbing it produces **the first duplicate**.
3. **A hunter** appears (before any reorganization) and **eats your duplicate**. With no duplicates left it **stops hunting you**; this is now a rule of the whole game.
4. **You kill (eat) the hunter.** After a short, noticeable delay **a new duplicate pops out** of you.
5. **A real carrier** appears, looking like the normal blue main cell (owner, 1.6). **Your duplicate attaches and strips its armour.** When it dies, **your cells turn blue**.
6. **Hold to reorganize.** The fog clears, the map opens and the full game starts.
- It plays only on a fresh start; **R restarts the normal game without it**.
- Toxic fog and toxic cells are not in the opening (maybe later).

**Choice made in building (owner may move it):** the reorganize comes last, after the carrier. Your duplicate is needed for the carrier, and a reorganize would fuse it away. 

**Proposal (as built)**
- Fog of war (owner, 1.6): you only see a circle round your cell (a smaller one round each duplicate). Nothing stays revealed. The circle grows with every step and opens to the whole screen at the end. Each new thing appears out in the fog, so you go looking for it.
- The hold cue: the cells pulse together with a soft heartbeat note.
- The hunter is too big to eat until it has taken your duplicate (owner, 1.6). Then it shrinks and you can eat it. It is slowed and kept just outside your cell. During the carrier step the carrier cannot wear your duplicate down, and its armour lasts about 2 s. The duplicate it gives is a normal blue one, not a mutant (owner, 1.7).
- Sounds: rising notes at each step, a bright plop when the duplicate pops, a chord when you go blue, another when the map opens.
- **N** skips it.

**Open**
- Should the full game also stage its systems in after the opening (for example, toxic cells and traps arriving a few minutes in)?
- Should it skip itself for returning players?

## 3. Zones and currents (ORIGIN 0.4)

**Status:** built on branch `origin-0.4-zones` (log entry 60); not yet playtested. As built (proposals): zones about 4000 units wide (odds light 0.3, dark 0.45, toxic 0.25), start in a light zone; currents are strong (320 units/s), push the main cell fully, and push duplicates out of formation, sometimes sweeping them away to wander (owner: more powerful, push duplicates away; log entry 61); zones tint the background until the GPU look in milestone 6.

**Decided:** the world has three kinds of zone, each with its own background.

| Zone | Food | Enemies | Prey | Carriers | Toxic enemies |
|---|---|---|---|---|---|
| **Light** | Lots | Very few | Almost none | None or rare | None |
| **Dark** | Little | Lots | Lots | Some | None or rare |
| **Toxic** | Varies | Lots | Varies | **The most** | **Lots** |

**Owner revision (2026-12-04, log entry 100; numbers proposals):** light = abundant food and prey, very few enemies and carriers, more antidote carriers; dark = slightly fewer enemies (hunters most), more carriers, lots of prey; toxic = the most carriers, slightly fewer enemies than dark, no food, very little prey, no antidotes.

**Owner revision 2 (2026-12-04, log entry 104):** prey never kill; prey bigger than you are surrounded like carriers; light zones: duplicates very hard to kill (only loose predators or a failed surround); dark zones: where you win mutations once the light zone has built your group; toxic zones: a choice, very easy growth (lots of prey, lots of smaller enemies) but almost impossible not to catch a toxin.

- **Currents:** slow streams that push everything along: shortcuts, hazards, and a reason to read the environment.

**Proposal**
- Zones are large regions of the endless map, generated from the world seed, with soft borders where the backgrounds blend.
- Light zones are safe places to recover; dark zones are where you grow; toxic zones are where you hunt genes. This gives every zone a reason to visit.
- Currents are visible as streaks and drifting particles in the background, and push enemies and food as well as the player's cells.

**Open**
- How large are zones, and how common is each kind?
- Does a current push the player's main cell? (Assumed yes, as an environmental force on top of the handling, never changing it.)

## 4. Mutation system rework (ORIGIN 0.5)

**Status:** the 15 mutations are built on branch `origin-0.5-mutations` (log entry 62); not yet playtested. DNA and the six hybrids are built too (log entry 66), also not playtested.

Replaces the current procedural stat-boost mutations.

**Decided**
- Fewer, more distinct mutations. Long-term target: **about 20 healthy and 10 toxic**. **First pass: about 10 healthy and 5 toxic.**
- Mutations should change how the group plays, not just add small stat boosts.
- **Healthy mutations (first list, complete, owner 2026-12-03):** spikes, flagella, glow, spores, magnet, camouflage, leech, **shell**, **tendrils**, **cleanser**.
- **Toxic mutations (revised by the owner 2026-12-03):** frenzy, bloat, **contagion** (was rot), **plague**, parasite (drifter removed).
- **Revisions (owner, after the lab):** frenzy attacks the closest thing in a huge range, has no hunger, can be called back; bloat is less hungry; plague is very hungry and divides into three; parasites are tiny, cling to healthy hosts (1.5x hunger each, stacking), breed onto any host, do not spread toxicity, and alone wander, starve and die fast; tendrils: anything linked ignores temptation, and the more linked the less hungry.
- **Leech (owner 2026-12-03):** when a leech duplicate kills an enemy, it feeds every duplicate (their hunger drops).
- **Shell:** a hard coat that takes one hit, cracks, and regrows after a while. **Tendrils:** duplicates link to their neighbours with sticky threads, so the group holds together. **Cleanser:** an anti-toxic mutation (how it works is a proposal below). **Parasite:** infected cells steal part of their neighbours' meals. **Drifter:** infected cells lose their grip on the formation and keep drifting off.
- Toxicity stays something to avoid: it spreads between duplicates, and antidotes cure it.
- **Hybrids:**
  - **Fully healthy hybrids require 3 specific healthy mutations.**
  - **Healthy + toxic hybrids require 2 mutations** (one healthy, one toxic).
- The player builds their own DNA over a run to help beat the boss.

**Decided (owner 2026-12-03): DNA and hybrids**
- Reorganizing no longer gives every duplicate a weak permanent copy of a fused mutation; it only lets the main cell birth that mutation.
- The DNA holds at most **6** fused mutations (may change); hybrids are made from DNA.
- Reorganizing with an **infected** mutation writes it into the DNA exactly like a healthy one; it takes one of the 6 slots (owner). The main cell then births it (infected).
- Hybrids act on **all duplicates**. First list:
  - **Purifier** (cleanser + shell + tendrils): tendrils link every duplicate that is close; none can be infected.
  - **Predator** (spikes + flagella + leech): when a killable enemy is in range, duplicates dash out, kill it and come back; the kill feeds everyone.
  - **Lantern swarm** (glow + camouflage + flagella): completely hidden from hunters; lures prey from much further away.
  - **Berserker** (flagella + frenzy): frenzy that can never starve.
  - **Reach (owner, after the lab):** only Purifier and Symbiote act on the whole group; Predator, Lantern swarm, Berserker and Bloom are carried by their own hybrid duplicates, which the main cell births (log entry 67).
  - **Bloom** (spores + bloat; name proposed): dying cells burst into infected spores that lure enemies in and kill them; every kill gives a new duplicate.
  - **Symbiote** (contagion + cleanser; name proposed): spreads and clings like a parasite, but as a buff instead of a drain.
- Not taken from the draft: Hive, Fortress, Thorn cysts, Spore plague, Brood parasite, Glowing rot.

**Proposal: what each mutation does** (on the duplicates that carry it; each has its own body part or look)

| Healthy | Behaviour |
|---|---|
| Spikes | Enemies that touch it are hurt; a hunter biting it has a good chance to fail and recoil |
| Flagella | A tail: keeps up at full speed, fetches food from twice as far, and resists currents |
| Glow | Lights up; nearby prey drift toward the light (a hunting lure) |
| Spores | When it dies it leaves a spore that hatches a new duplicate a few seconds later (if nothing eats it) |
| Magnet | Pulls nearby food toward the group |
| Camouflage | Hunters only notice it from close by; a mostly camouflaged group is hard to find |
| Leech | (decided) its kills feed every duplicate |
| Shell | (decided) takes one hit, cracks, regrows after about 20 s |
| Tendrils | (decided) linked to neighbours: the group resists currents, traps' lure and being swept apart |
| Cleanser | Never infected; slowly cures infected duplicates it touches and slows the spread around it |

| Toxic | Drawback (worse the more of the group is infected) |
|---|---|
| Frenzy | Faster and jittery, but starves much faster |
| Bloat | Swells big and slow, lags behind, easy for hunters to catch |
| Rot | Slowly wastes away and dies; spreads by touch more readily |
| Parasite | (decided) steals part of its neighbours' meals |
| Drifter | (decided) keeps drifting out of formation to wander |

- How you get them stays as now: kill a carrier to get a mutant duplicate, reorganize to fuse its gene into the main cell, which then gives it to some newborn duplicates. Toxic cells and traps infect; antidotes cure.
- Build order: the 15 mutations first (replacing the procedural stat mutations), hybrids second once their recipes are decided.

**Proposal (earlier)**
- Each mutation is a visible behaviour with its own body part or look, so the group's appearance shows its DNA (no panel needed).
- Toxic cells work normally but with a small debuff; the cost grows with how widespread the infection is (a few infected cells is fine, most of the group is a disaster).
- Healthy + toxic hybrids exist only on infected cells and last until those cells are cured or die (temporary outbreaks), rather than being written permanently into the DNA.
- A random subset of mutations appears in each run, for replayability.
- Example hybrids from the discussion: Spikes + Rot = thorn cysts (spikes infect enemies, who spread it among themselves); Flagella + Frenzy = stronger turning bursts with faster starving.

**Open (discuss when this milestone starts, one question at a time)**
- Recipes for the 3-gene healthy hybrids and the 2-gene toxic hybrids.
- Is there a limit on how many mutations you carry (slots), or does the 3-gene recipe requirement do that job?
- Are toxic hybrids temporary (proposal above) or permanent?
- How mutations are gained and kept (reuse the current carrier-kill and reorganize-fuses rules, or simplify).

## 5. Reorganize payoff and kill feedback (ORIGIN 0.6)

**Status:** built on branch `origin-0.6-payoff` (log entry 68), following the proposal below; not yet playtested.

**Decided**
- **Reorganizing has an effect that grows more prominent the more duplicates you fuse**, so a big fusion looks and feels huge (matches the duplicates² score).
- **Kill feedback:** when a carrier (or enemy) dies, it bursts, and your cells visibly soak up what's left.

**Proposal**
- The reorganize effect: a ring or wave of light whose size, brightness and sound follow the score, plus a brief camera push. Small fusions are gentle; large ones shake the screen.

## 6. Visual upgrade on the GPU (ORIGIN 0.7)

**Status and plan (2026-12-03):** work started early on branch `pixi-origin` and is **paused until this milestone**, so it is not redone while mutations and zones change. What exists there:
- Log entry 51: the post-processing presets (to be removed, as decided below), with the L panel and V key.
- Log entry 52: PixiJS v8 installed (no bundler, import map) and **build step 1 of 5 done**: metaball cells and enemies on the GPU, divisions that pinch, a reorganize that melts the group into one cell. 51 duplicates plus about 150 enemies ran at about 730 fps on the owner's RTX 5060 Ti. P cycles liquid, painted and old.
- A fix for the picture zooming in when the automatic resolution changes.

**Started 2026-12-03 (log entry 71):** `pixi-origin` merged into branch `origin-0.7-gpu` and the presets removed. Next: build step 2.

**When this milestone starts:** bring `pixi-origin` up to date with `main` (expect conflicts in `OriginStage.ts`, whose drawing was split into layers there), remove the presets, then continue with the remaining build steps, showing the owner screenshots after each:
2. Cell surface: wet highlights, darker rim, a membrane that slightly lenses the background, drifting organelles, glow for mutants, murk for toxic cells; painterly, not 3D slime.
3. Living background: a flowing shader in place of the baked pour tiles. It becomes the zone backgrounds from milestone 3 and gets the depth-of-field blur.
4. Brush stamping: tethers, trails, splashes and rings stamped from brush textures (`assets/textures/`, CC0 or self-made, listed in `SOURCES.md`).
5. The cell designer (`?stage=cells`) tunes the new settings live.
**Owner (2026-12-03):** the reorganize hold should become a meld: as soon as you hold, the duplicates goo inward toward the main cell as sticky blobs and merge into one larger main cell, about 1 s in all. The motion and timing are already in 0.2 (entry 54); the gooey melding look is built here.
Then: microscope glass, depth of field by layer, subtle ink plumes, and looks for the mutations from milestone 4.

**Decided**
- Make it feel like looking **through a microscope**, with a **slight glass effect**.
- **Remove the current post-processing presets** (Ink & wash, Lit specimen, Deep gloss); the owner does not like them.
- **Depth of field by layer:** background layers blur with distance, the gameplay layer stays sharp.
- **Metaball cells** (liquid, merging surfaces).
- **Ink plumes**, kept **subtle** (for example, toxic cells leaking colour that diffuses).

**Proposal**
- Follow the step-2 plan already written (PixiJS, cells drawn on the GPU, flowing shader background, brush stamping), dropping the presets and starting from a clean, minimal microscope look.
- Zone backgrounds from milestone 3 become shader backgrounds here.

**Decided (owner, 2026-12-03):** duplicates that touch join by **short sticky bridges**, a small wet neck that stretches and snaps. Each keeps its own body, rim and nucleus, so the group stays countable. Only reorganizing melts them into one. (Built in `pixi-origin`, step 1.)

## 7. Music driven by group size (ORIGIN 0.8; first version built on `origin-0.8-music`, log entry 88)

**Decided**
- **The number of duplicates you have changes the music, in stages.**

**Proposal**
- The music has layers (for example at 1, 5, 15, 30 and 50 duplicates). Each stage adds a voice; losing cells thins it again; reorganizing resolves into one full chord.
- Built so the owner's own music can replace the placeholder layers later (one file per layer).

**Decided (owner, 2026-12-04, log entry 100):** three songs, one per boss (known from the start of the run), in the style of a pocket operator drum machine: the Mire heavy bass and thumpy, the Bulwark high energy, the Umbra slightly ominous; selectable in the lab. Built (patterns and sounds proposals). Round 2 (owner, entry 101): calmer start, synth melodies, closer to the pocket operator "tonic", no loud scratchy layers. Round 3 (owner, entry 102): that melodic Mire became the Bulwark; the new Mire is mostly kick and bass. Round 4 (entry 103): slower and industrial (machine kit).

## 8. The boss as an event (ORIGIN 0.9; first version built on `origin-0.9-boss`, log entry 90)

**Decided:** the boss becomes a **set-piece event** when it appears, not just a stronger enemy. **The design needs discussion before any work starts.**

**Decided (owner 2026-12-04):** the boss's arrival is marked by the **screen darkening** (chosen over the currents shifting as the mood-setter). It **always sees you** (owner 2026-12-04: no hiding by keeping still; the stillness idea is dropped). Each run gets **one of three boss types that behave differently** (owner 2026-12-04: presets, not traits that specific DNA builds counter).

**Decided (owner 2026-12-04): the three boss types** (replacing Claude's Stalker/Charger/Brood mother proposal):
- **Toxic boss:** toxic; infection is its weapon.
- **Shielded boss:** has a shield and lots of minions.
- **Shadow boss:** makes the level dark and attacks sneakily: it lures, and tries to separate your duplicates from you.

**Decided (owner 2026-12-04):** all three are **defeated the same way** as today: the boss shrinks each time it buds a minion, and you absorb it once it is small enough.

**Proposal (Claude, details for each type; numbers to tune in play):**
- **Toxic boss:** its minions are toxic cells; a duplicate that touches them or the boss is infected (an infection counts as a meal, so it still buds and shrinks). It leaves a trail of toxic clouds that infect. The usual cures (antidote carriers, cleanser, Purifier) work as normal.
- **Shielded boss:** a glowing shield ring; touching it kills, and it stops the boss from budding while up. The shield drops for a few seconds after its minions swarm out in a big wave (these wave buds do not shrink it), so the fight is: thin the swarm, then strike while the shield is down. The ring flickers just before it drops.
- **Shadow boss:** the level goes dark around you while it lives (you see only a small circle round your group, like the opening's fog). It does not circle in plain sight: it waits out of view, drops lures (fake food) near your duplicates, and darts in to snatch a duplicate that strays from the group, then backs off. Built details: a lure is not a trap (no infection); a duplicate that reaches it is left out there, wandering. The shadow boss can only take duplicates that have left the group (the group itself is safe from its touch). Each lunge buds a minion, so it shrinks like the others.
- **Decided (owner 2026-12-04):** sizes by type: toxic the biggest, shielded in the middle, shadow slightly smaller. The toxic boss and its minions are really slow. (Built: 1.3x, 1x, 0.8x the boss size; toxic and its minions at 0.4x speed; numbers proposals.)
- **Decided (owner 2026-12-04):** the boss event is almost a boss stage: kill the boss within a time limit or you lose. **Losing = your unbanked progress and one level** (owner).
- **Built (log entry 92; details proposals):** a time limit per type (toxic 150 s, others 120 s); no ordinary enemies, carriers, toxic cells or traps spawn during the fight (food does). The clock is shown in the world, not a HUD: the dark at the screen's edge closes in, and a heartbeat thumps in the last 20 s. Out of time: the meter empties, the group dissolves (counted as unbanked progress), you drop a level and the world grows back by your last growth step (you are smaller again); banked points stay. The boss withdraws and comes back after 2000 more banked points (a new random type).
- **Decided (owner 2026-12-04, round 2; replaces earlier details where they differ):**
  - **When:** the boss comes after 30 minutes of play or once your DNA is full, whichever is first (replaces 5000 points).
  - **Arrival:** it brings you 5 random duplicates. Once it is out, only food spawns: no ordinary enemies, prey or traps.
  - **Toxic boss:** you are trapped in a large circular arena, where it spawns and searches for you. The arena's outer ring is toxic: duplicates that enter turn toxic and wither, even with a cleanser.
  - **Shadow boss:** it knows where you are at once, and you cannot outrun it.
  - **Brute (shielded) boss:** it hunts you down, and once it has found you, you cannot escape it.
  - **Losing:** you lose your mutations and shrink.
  - **Round 3 (owner 2026-12-04):**
    - The Mire's arena has no wall: you can leave, but beyond the arena it is all toxic water that withers your duplicates, so you only waste time.
    - The Mire's clock starts only once it has found you.
    - The Umbra repeats a cycle: a small wave, lures to draw some of your duplicates out, then a sneak lunge.
    - Losing removes toxic infections too.
    - The 5 duplicates the boss brings are **your own** (born from your DNA, like the main cell's births), not random mutations (owner correction).
    - If nobody strays, the Umbra does **not** lunge at the group (owner).
  - **Names** (owner asked Claude): **the Mire** (toxic), **the Bulwark** (brute, shielded), **the Umbra** (shadow).
- All three: the screen darkens as it arrives; it always sees you; which one comes is random each run.
- **Open:** names.

**Ideas to discuss (proposals):** the screen darkens and the currents shift when it arrives; it hunts by sensing movement, so stillness hides you; each run's boss has a random trait that different DNA builds counter.

---

## Mass and endless growth (first slice built in 0.7, log entry 81; owner 2026-12-03)

Redo the sizing of everything around **mass**. **Built together with the liquid (metaball) cells of milestone 6 (owner).**

**Decided (owner)**
- Everything has mass, and mass adds up:
  - a division really splits the parent's mass in two;
  - a reorganize makes a main cell whose mass is the sum of all the cells fused.
- No zoom-out cap: ORIGIN can in theory run endlessly, with you growing bigger and bigger.
- The world grows with you: the bigger you are, the bigger enemies, food and everything else can be.
- Smaller things **conglomerate** once you have outgrown them (they clump into bigger things instead of vanishing).

- **Mass is the area** of a cell (owner agreed).
- **Everything is relative to your size, so the handling never changes** (owner agreed).
- **Feeling bigger (owner 2026-12-03):**
  - **Zoom lags behind growth:** after a reorganize you fill much more of the screen, then the camera slowly pulls back out over about 10–20 s (time is a proposal).
  - **See what you outgrew:** former threats drift past as specks, then clump and fade into background texture.
  - **Parallax:** background layers shift more slowly relative to you as you grow.
  - **Rejected:** layers of scale that change the world's look (they would cap how many times you can grow), and heavier sound and motion on a big main cell.

**Proposals (Claude, for discussion)**
- **Mass is the area** of a cell (radius = sqrt(mass)), so two halves look right and a fusion of many small cells is visibly but not absurdly bigger.
- **Relative units:** every size, speed and distance is measured relative to the main cell's size, and the camera zooms to keep you the same size on screen. This removes the cap without numbers growing out of control.
  - A floating origin (re-centring coordinates now and then) keeps precision over very long runs.
- **Spawn bands:** things spawn in sizes relative to you (for example 0.2x to 3x your mass), so the mix on screen always looks about the same.
- **Conglomeration:**
  - Food and enemies far below the smallest spawn size drift together and merge into a clump of the summed mass, which then behaves like a thing of the new size.
  - Below a hard floor they fade into background texture.
  - This also caps how many objects exist (performance).
- **Duplicates:**
  - Newborns are half the parent's mass.
  - Hunger and eating scale with mass, so a large group costs more to feed.
  - Balance check: the duplicates² score and the 50-duplicate cap still work once mass adds up.
- **Handling:** speeds stay the same on screen (relative units), so the shared handling model is untouched.

**Open**
- The 1000-point ending is gone (log entry 70). What ends ORIGIN instead (absorbing the boss?) is open.
- What happens to the boss and the zones at large sizes (do they scale too)?

## Tools

- **Quiet run log** (owner asked, 2026-12-04; built on `origin-runlog`, log entry 98). One small JSON file per ORIGIN run, nothing on screen: reorganizations (time, duplicates fused, level, growth), duplicates lost by cause, mutations and hybrids gained, boss arrivals and attempts, how and when the run ended, frame rate and resolution, and (owner, after the first logged run) time and losses per zone and the zone of each reorganization. FLOW.exe and the ORIGIN edition write `runs/` next to the program; a browser keeps the last 10 runs in its storage; the lab's Tools tab shows and copies the last run. **Proposal:** the file format (`flow-origin-run/2`).

- **Menu and settings** (owner asked, 2026-12-04; built on `origin-menu`, log entry 105). The title and pause menu are drawn on the canvas over an abstract liquid backdrop (no gameplay behind it, no page buttons); the cursor is a small cell on the shared handling (owner-tuned, unchanged); Settings has volume, music, sounds, resolution (50–100%), mouse speed and fullscreen, saved and applied live; FLOW.exe opens fullscreen and a browser goes fullscreen on the first click. **Proposals:** the look, the item lists, the setting ranges.

## Parking lot (liked, not scheduled)

- **Duplicates that can block a few hits before dying** (owner idea after the first logged playtest, 2026-12-04: "leave that for now").
- Replacing UI with world cues. The Y panel stays a developer tool for now.
- Toxic fog in the opening, and toxic fog as visible murk in general.
- A group "pulse" that shows hunger (breathing faster as hunger rises).
- Herding small creatures with a big group.
- Hunger shown as transparency (hungry cells turn glassy).
- Microscope focus "breathing", snapping sharp at key moments.
- Brownian particles pushed aside by your cells.
- A stained-slide colour shift with each reorganization.
- Wandering off-screen cells leave a faint trail back toward them.
- The camera nudges toward anything new the first time it appears.
- A heartbeat when hunters are close; near-silence when the boss arrives; each mutation with its own sound.
- Fossil echoes of lost cells drifting in the background; faint fish shadows late in the stage, foreshadowing HUNT.

## Changelog

- **5.8** (2026-12-04): microscope zoom before the opening, thick FLOW title, leech redone (log entry 108).
- **5.9** (2026-12-04): microscope intro redone as a rushing zoom through seven layers (slide, cell, nucleus, DNA, atom, atom's nucleus, one dark cell), about 2 s of black, then the pop (log entry 109).
- **5.10** (2026-12-04): microscope intro longer, on the GPU and seen through out-of-focus glass; a hold-left-button icon at the opening's reorganize step (log entry 110).
- **5.11** (2026-12-04): movement update (smooth handling, camera, pointer leash, closer group), restart always lands after the intro, mouse sensitivity (log entry 111).
- **5.12** (2026-12-04): movement made from scratch (the aim lives in the world, gliding camera), older movements kept as lab choices, lab keeps clear of its panels and pauses on right click (log entry 112).
- **5.13** (2026-12-04): the entry 111 movement is the main one; old and experimental are lab-only; white dot menu cursor (log entry 113).
- **5.14** (2026-12-04): game version 0.10.0; critical review in `REVIEW_0.10.md`, proposals only (log entry 114).
- **5.15** (2026-12-04): the mutation tree: 5 healthy + 3 toxic kinds, four leaves bond in pairs into complexes and then a final hybrid that acts on the main cell, passives, a corner icon tree (log entry 115, `MUTATION_TREE.md`; on branch `mutation-tree`).
- **5.16** (2026-12-04): the mutation tree, round 4: one main per run (spikes, shell, cleanser, plague) with gated carriers, leech and spores back as supports, 16 hyper-mutation abilities, seven finals (Spear, Bastion, Garden, Leviathan, Mirror, Pandemic, Blight), each with a formation and a right-click ability (log entry 116; on branch `mutation-tree`).
- **5.17** (2026-12-05): no reorganizing after the final, both mouse buttons use its ability; the main cell grows on screen each reorganize and takes a look per final; much larger Leviathan; DNA bubbles and the E key removed; hyper-mutations in the lab; `MUTATION_TABLE.md` (log entry 117).
- **5.18** (2026-12-05): menus revamped: title in six stage columns (only ORIGIN open), white circle cursor, side pause menu with Settings, Lineage (past runs and their genes), Lab, Restart, Main menu; hold the left button to skip the intro (log entry 118; branch `menus`).
- **5.19** (2026-12-05): what's new on clicking the version (game version 0.13.0; every update now bumps the version with notes), the Lineage page drawn as a tree, an All genes page in Lineage (temporary) (log entry 119).
- **5.20** (2026-12-05): the lab's dev view: a mass number (radius squared) over every body in the world, including food now it has a radius; middle-click pause and point at anything for a full card (hunger, mass and more) (log entry 120; game version 0.14.0).
- **5.21** (2026-12-05): `Documents/MASS_AND_GROWTH.md`, a reference doc on how mass, growth, the reorganize meter and the mass-growth world-shrink actually work; Settings has a Show FPS option (log entry 121; game version 0.15.0).
- **5.22** (2026-12-05): hyper-mutations round 5: every hyper-mutation readable in the lab; Panacea fully immune; Thornback renamed Quils (automatic ranged attack); Halo converts toxic enemies it draws in; Mender shares hunger continuously; new pairs Happy Parasite, Happy Frenzy, Hive, Rabid, Ravager; plague shown as a special (not main) kind in Lineage, last and its own colour, and converts all current DNA to plague if caught at any point (log entry 122; game version 0.16.0).
- **5.7** (2026-12-04): mutation looks round 2 and the pause pop-up (log entry 107).
- **5.6** (2026-12-04): mutation looks and movement (log entry 106): shaped carriers wearing their parts, ooze, darker plague, jerky frenzy, heavy bloat.
- **2.3** (2026-12-03): owner decided DNA (no weak copies, 6 slots) and the first six hybrids, all acting on every duplicate.
- **2.4** (2026-12-03): infected mutations fuse into the DNA like healthy ones (one slot each); names Bloom and Symbiote proposed; DNA and hybrids built (log entry 66).
- **2.5** (2026-12-03): milestone 5 (reorganize payoff, kill motes) built.
- **5.5** (2026-12-04): new Tools line: the canvas title and pause menu with a handling-driven cell cursor, a settings screen (volumes, resolution, mouse speed, fullscreen) and auto fullscreen (owner asked; branch `origin-menu`, log entry 105).
- **5.4** (2026-12-04): third logged playtest (log entry 104): prey never kill, big prey surrounded, light zones safe, toxic zones easy growth but infectious water.
- **5.3** (2026-12-04): the Mire slower and industrial (log entry 103).
- **5.2** (2026-12-04): boss songs round 3 (log entry 102): the melodic song moves to the Bulwark; a new kick-and-bass Mire.
- **5.1** (2026-12-04): boss songs round 2 (log entry 101): calmer start, synth melodies, pocket operator "tonic" style, no crunch.
- **5.0** (2026-12-04): second logged playtest (log entry 100): zones follow the owner's new rules; three boss songs (drum machine), boss picked at run start, lab music picker.
- **4.9** (2026-12-04): first logged playtest (log entry 99): run log adds zones; enemy nerfs and easier dividing; duplicate shields parked.
- **4.8** (2026-12-04): new Tools section: the quiet run log (owner asked; log entry 98).
- **4.7** (2026-12-04): optimization pass (owner asked; log entry 97): effects drawn on the GPU, always full resolution, developer tools only in the lab.
- **4.6** (2026-12-04): visual polish pass on its own branch (owner asked; log entry 96): lit GPU background, finish pass, cells with volume, smoother effects, title and pause menu, even frame steps.
- **4.5** (2026-12-04): the boss's 5 duplicates are your own; the Umbra never lunges at the group (owner, log entry 95).
- **4.4** (2026-12-04): boss round 3 (owner, log entry 94): the Mire's arena has no wall (outside is all toxic), its clock waits until it finds you; the Umbra's wave, lure and lunge cycle; losing cures infections too.
- **4.3** (2026-12-04): boss round 2 (owner, log entry 93): 30 minutes or full DNA, 5 gift duplicates, only food during the fight, toxic arena, shadow and brute inescapable, losing costs mutations and size; names.
- **4.2** (2026-12-04): boss stage with a time limit; losing costs unbanked progress and a level (owner); details proposed and built.
- **4.1** (2026-12-04): boss sizes and toxic slowness (owner, log entry 91); the boss-stage idea with a time limit recorded as under discussion.
- **4.0** (2026-12-04): 0.9 first version built (log entry 90): the three boss types, arrival darkening, lab buttons; shadow and toxic details adjusted so every type can be beaten.
- **3.9** (2026-12-04): all three bosses are defeated the same way (owner); behaviour details proposed.
- **3.8** (2026-12-04): the three boss types decided by the owner: toxic, shielded with many minions, shadow (dark level, lures, separates duplicates).
- **3.7** (2026-12-04): boss event: one of three boss types per run, behaving differently (owner); three types proposed.
- **3.6** (2026-12-04): boss event: it always sees you; hiding by stillness dropped (owner).
- **3.5** (2026-12-04): boss event: the screen darkens when it arrives (owner). Discussion continues one question at a time.
- **3.4** (2026-12-04): scope removed (darker veil kept), stronger depth of field, duplicate cap 100 (owner), liquid sped up for it (log entry 89). 0.9 (boss event) waits for design discussion.
- **3.3** (2026-12-04): 0.7 complete (scope optics, entry 87). 0.8 started on `origin-0.8-music`: placeholder music in five layers by duplicates (1, 5, 15, 30, 50), smoothed; a reorganize resolves into a chord; a slot for the owner's layer files (entry 88).
- **3.2** (2026-12-04): microscope glass and depth of field built, subtle, O toggles (log entry 85).
- **3.1** (2026-12-04): owner: enemies divide less with a cap per line, nothing spawns on screen, 25% less food. Subtle ink plumes from toxic cells built; depth of field and microscope glass held (they would add haze, which the owner just asked to remove). Log entry 84.
- **3.0** (2026-12-04): owner: growth must clearly feel bigger; outgrown things clump only when much smaller; 25% fewer enemies. Parallax slowing and a background that grows with the lagging zoom built (log entry 83).
- **2.9** (2026-12-04): mass growth first slice built (fused mass shrinks the world around you, lagging zoom, outgrown enemies clump and fade; log entry 81). Parallax, mass-scaled hunger and a floating origin not built yet.
- **2.8** (2026-12-03): milestone 6 started (merge done, presets removed).
- **2.7** (2026-12-03): mass plan decisions: area, relative units, lagging zoom, outgrown things, parallax; world-look layers and heavier sound rejected; built with milestone 6.
- **2.6** (2026-12-03): "Mass and endless growth" plan added (owner goals plus proposals); hybrid reach recorded (Purifier and Symbiote group-wide, the others their own duplicates, log entry 67).

- **2.2** (2026-12-03): owner revisions to frenzy, bloat, parasite, tendrils; rot renamed contagion; plague added; drifter removed.

- **2.1** (2026-12-03): the 15 named mutations built (behaviour table approved by the owner); toxic drawbacks scale with the infected share.

- **2.0** (2026-12-03): milestone 4 started. Owner decided Leech (kills feed the group) and completed the lists (healthy + shell, tendrils, cleanser; toxic + parasite, drifter). Proposed behaviour for every mutation.

- **1.9** (2026-12-03): owner first look at 0.4: currents made stronger; they push duplicates away and can sweep them off. Owner moved on to milestone 4.

- **1.8** (2026-12-03): milestone 3 (zones and currents) built; open questions answered with proposals to playtest.

- **1.7** (2026-12-03): the opening's carrier dies quicker and gives a normal duplicate; owner approved the opening and moved on to milestone 3.

- **1.6** (2026-12-03): the opening's vision only grows (nothing stays revealed) and fills the screen at the end; the hunter cannot be eaten until it has taken your duplicate; the carrier looks like the blue main cell.

- **1.5** (2026-12-03): opening revised by the owner: fog of war; a hunter eats the first duplicate, then you eat it and a new duplicate pops out; a real carrier, stripped by your duplicate, turns you blue; the reorganize comes last; R no longer replays it. Hunters only hunt you while you have duplicates (was fewer than 3).

- **1.4** (2026-12-03): milestone 2 (the opening) built; the 0.2 hold no longer charges before the group is ready.
- **1.3** (2026-12-03): owner playtest of 0.2: a click only acts when duplicates are wandering; holding pulls the whole group in (about 1 s in all) with a rising sound; the gooey meld is added to milestone 6.
- **1.2** (2026-12-03): milestone 1 built (as-built details added). Milestone 6 gets the plan for the paused `pixi-origin` work, which waits until then; the sticky-bridges decision replaces its open question.
- **1.1** (2026-12-03): hunters ignore fewer than 3 duplicates (main cell not counted); the opening's hold-to-reorganize prompt is a world cue, not text.
- **1.0** (2026-12-03): first version, from the owner's decisions on the opening, controls, zones, mutations, visuals, audio and the boss.
