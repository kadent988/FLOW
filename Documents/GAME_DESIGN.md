# FLOW — Game Design Document

**Status:** Design in progress (last updated December 1, 2026)  
**Genre:** Experimental, stage-based 2D game  
**Primary input:** Mouse movement, with mouse-button actions in selected stages  
**Core theme:** The flow of life expanding outward, from a single cell to civilization, the galaxy, and finally nowhere.  
**Target length:** About 60–65 minutes across five stages, followed by an endless final stage.

**How to read this document:** Everything is a confirmed decision unless it is marked **Proposed** or listed under **Open questions**. Proposals are ideas we liked but have not locked in; they should be tested or discussed before becoming requirements.

---

## 1. High concept

**The player is the flow.** Not a cell, a fish, or a star, but the flow of life itself, expressed through whatever form life takes at each stage. The game is somewhat like *Spore* in its arc from microscopic life to space, but the player is never one organism. They are the flow of life of that stage.

**Each stage is further out than the last.** The game zooms outward: the microscopic world, the ocean, the planet, the galaxy, and finally nowhere. Every transition is a pull back in scale, so the previous world becomes a detail inside the next.

| # | Stage | Scale | Player's visible self | Mode | Target length |
|---|---|---|---|---|---|
| 1 | ORIGIN | Microscopic | A cell, then a group of cells | Body | ~10 min |
| 2 | HUNT | Ocean | A fish | Body | ~15 min |
| 3 | BREATHE | Planet | Sunlight, leaving vegetation | Trace | ~5 min |
| 4 | CIVILIZATION | Planet | A warm glow, leaving cities | Trace | ~15 min |
| 5 | EXPANSION | Galaxy | A star, leaving a constellation | Body + trace | ~15–20 min |
| 6 | ALONE | Nowhere | A trail of abstract shapes | Trace | Endless |

BREATHE and CIVILIZATION form one **Earth chapter**. BREATHE is a short visual prologue that sets up CIVILIZATION.

ALONE is the furthest out because it is nowhere. It is inspired by the SpongeBob episode "SB-129," in which Squidward ends up in a white void between times and is left completely alone.

## 2. Design pillars

### You are the flow
The flow is the one thing that persists while everything else changes. Its form changes in every stage; the player's relationship to it does not.

### One handling, many expressions
The movement handling is identical in every stage. A cell handles exactly like a fish, sunlight, or a star. What changes is how each form expresses that movement visually, plus each stage's own mechanics.

### The world is the HUD
There is no HUD by default. All feedback comes from the world and the player's form. A very slight HUD element may be added only if playtesting shows something cannot be communicated visually.

### Visible transformation
Progress is shown by the player and the world visibly changing, never by numbers or progress bars.

### No resets
The player is never sent back to an earlier stage or section. Some stages allow unbanked or recent progress to be lost, but never a reset.

### Rising, then releasing, pressure
Complexity and the consequences of failure escalate from ORIGIN to EXPANSION, then disappear entirely in ALONE. BREATHE is a deliberate pause.

### Strong stage identities
Each stage has a distinct visible self, environment, visual language, and emotional tone while still feeling like part of FLOW.

### Controlled scope
FLOW is not a scientific simulator, a full city-builder, or a space simulator. Systems should be readable, satisfying, and achievable for a small development effort.

---

## 3. Shared systems and rules

### 3.1 Handling and expression
Movement is split into two layers:

- **Handling** is how the flow responds to the mouse: acceleration, momentum, easing, and turning. One shared model is used unchanged in every stage.
- **Expression** is how each stage's form visibly reacts to that movement: cells stretching and bunching, a fish body bending, sunlight smearing into glow, a star trailing a corona.

**Proposed:** Environmental forces (such as gravity in EXPANSION) may push the flow, but they never change how the flow responds to the mouse.

### 3.2 Body stages and trace stages
The stages alternate between two modes:

- **Body stages** (ORIGIN, HUNT, EXPANSION): the player sees themselves as a body moving through a world, with survival pressure.
- **Trace stages** (BREATHE, CIVILIZATION, ALONE): the player's visible self leaves a permanent trace that reshapes the world.

EXPANSION bridges both: the player is a star, and the stars they restore stay lit behind them as a permanent constellation. ALONE is the purest trace stage: there is nothing left but the mark.

In every stage, the player can always see a visible self.

### 3.3 Feedback without a HUD
Information the player needs is carried by the world:

- **HUNT health:** the fish's vibrancy. Damage dulls colours, frays fins, or weakens the trail; recovery restores them.
- **CIVILIZATION sunlight supply:** the flow's glow, which dims as it is used and slowly brightens.
- **CIVILIZATION strain:** greying vegetation around overdeveloped cities.
- **CIVILIZATION launch progress:** the rocket being built at its launch site.
- **EXPANSION decay:** restored stars visibly dimming. Locked milestones are stars that burn steady.
- **Stage progress in general:** the world visibly filling in, and the music building as progress is made.

Cues must not rely on colour alone. Brightness, size, and motion should carry the same meaning, so the game stays readable for colourblind players.

### 3.4 Failure by stage

| Stage | Failure model |
|---|---|
| ORIGIN | Cells can be lost to hunger or larger enemies, losing progress since the last reorganization. Reorganized progress is permanent. |
| HUNT | Taking enough damage or being eaten causes regression. |
| BREATHE | No challenge. |
| CIVILIZATION | Real challenge: areas can be overdeveloped and vegetation can be starved. |
| EXPANSION | Progress constantly decays and must be actively maintained. |
| ALONE | No progress and no failure. |

### 3.5 Transitions
Every stage ends with a **moment the player chooses**, typically a click, followed by an **outward zoom** into the next scale. Examples: the final reorganization click in ORIGIN, and launching the rocket in CIVILIZATION.

### 3.6 Audio
- Sound effects are in scope from the start.
- Music will be written later by the project owner. Use placeholder tracks for now, and give every stage its own music slot so final tracks can be dropped in without code changes.
- **Proposed:** Movement-reactive sound, such as pitch or texture following the flow's speed.

---

## 4. Stage design

## Stage 1 — ORIGIN

**Scale:** Microscopic.  
**Visible self:** One cell, which divides into a group and reorganizes into larger cells.  
**Length:** About 10 minutes, roughly 3–5 growth cycles.  
**Pressure:** Low, but rising across cycles.

### Core loop
1. **Grow.** The cell absorbs nutrients and grows.
2. **Divide.** At a growth threshold, the cell divides automatically.
3. **Hold the group together.** The player steers the group as a whole. Extra cells (all except the main cell) get hungry over time. Hungry cells drift away from the main cell to forage on their own and rejoin the group once they have eaten.
4. **Reorganize.** The player holds the mouse button to reorganize (a short click instead gathers wandering duplicates; see `ORIGIN_ROADMAP.md` milestone 1), and the cells fuse into a single larger, more complex cell. This permanently banks progress.
5. **Repeat.** The new cell grows and divides again.

### Losing cells
- A cell is lost only when it **starves** or is **absorbed by a larger enemy cell**.
- Losing cells loses the progress made since the last reorganization, so the player needs to grow and divide again.
- Drifting cells are not lost; they can return once they find food.

### The central decision
Staying grouped covers more ground but leaves cells exposed to hunger and enemies. Reorganizing makes progress permanent and ends that risk. The game is about choosing **when** to reorganize.

### Threats
- Enemy cells follow an agar.io-style rule: **bigger absorbs smaller.**
- Enemy cells can also divide, and may absorb the player's cells accidentally.
- Threats are introduced gradually across cycles rather than all at once. Example ramp, to be tuned: cycle 1 with almost no threats; hunger next; passive enemies after that; enemies that hunt and divide in later cycles.

### Visuals
- The cells stay fully cellular throughout ORIGIN. They do not evolve toward a fish shape.
- Each reorganized cell is visibly more complex inside: more organelles and richer internal motion.
- **Proposed:** The group visibly stretches during fast movement and bunches up when slowing, as expression only.
- **Proposed:** Reorganized cells follow a fixed progression of complexity rather than being shaped by the player's movement.
- **Proposed:** A drifting cell shows how far it has wandered and how hungry it is by dimming and by a thinning connection to the group.

### Teaching (proposed)
No tutorial text. The first reorganization happens automatically so the player sees what it looks like. After that, the cells pulse in sync or drift toward each other when ready, as an invitation to hold the button. If the player never does, the group eventually consolidates on its own so no one gets stuck.

### Mutations (owner, 2026-12-02)
The player wants healthy mutations and avoids toxic ones. All effects are passive (no new controls) and act mostly on the duplicates, not the main cell. Nothing carries over into HUNT.

**Confirmed decisions** (owner, rounds 1–9, 2026-12-02)
- **Procedural:** a mutation is made from a seed: random bonuses (healthy) or a debuff (toxic), and a matching cell species, so a carrier, its mutant duplicates and their toxic versions look alike.
- **Carriers:** large, armoured, never divide or hunt. They are common around the map (a density, no spawn timer), appear from the start, and only ever hold healthy mutations. Health grows with size.
- **Fighting a carrier:** near one, duplicates surround it and feed on it. Fleeing fast or far calls them back. Duplicates wear it down together and it wears them down. It visibly withers (shrinks, greys, loses plates); no health bar.
- **Killing a carrier gives one mutant duplicate.** Only that duplicate and its daughters pass the mutation on; if they all die, it is lost. The main cell can birth that mutant (a chance per birth) only after a reorganize has fused it.
- **Bonuses act only on the mutant itself.** Reorganizing fuses every mutation the group carried into a weaker permanent version that acts on every later duplicate. Genes do not stack, and every effect is capped.
- **Healthy bonuses:** speed, less hunger, wanders later, longer reattach reach, more growth from food, spikes, armour, immunity (resists infection), an extra life on a cooldown, cleanse (cures nearby toxic duplicates), slow (slows nearby enemies), growth (later duplicates are bigger), purify (slowly removes a permanent toxic debuff).
- **Toxic debuffs:** slower, hungrier, wanders sooner, less growth, starves sooner, contagion (spreads its toxin faster), attraction (drawn to toxicity and enemies), freeze, erosion (slowly removes a permanent buff).
- **Infection** comes only from traps and toxic cells, never from hunters. Infected duplicates look sick, slowly spread the toxin to duplicates they touch, and die after a while. Traps lure nearby duplicates.
- **Antidote carriers:** some carriers are antidotes. Killed, one bursts into hostile small cells; eating them all cures every toxic duplicate and removes one permanent toxic debuff.
- Toxic genes make the stage harder but **never end it**. Healthy mutations are stronger than toxic ones.
- Duplicates are smaller than the main cell, so the player stands out.

**Proposals (not confirmed):** every number and range in `OriginConfig.ts` and `Mutations.ts`; the looks of carriers, traps, toxic cells and the antidote.

**Mutation tree (2026-12-04, entry 115; owner direction, "all just ideas for right now"; every detail a proposal):** 5 healthy kinds (spikes, shell, glow, cleanser, tendrils) and 3 toxic (plague, parasite, frenzy). Four leaves (one per reorganize, repeats allowed) bond in pairs into complex mutations, and those into a final hybrid that acts on the main cell. Every leaf gives all duplicates a weak passive. A faint icon tree in the corner shows the DNA. This replaces the older DNA and hybrids. Full design and open questions: `MUTATION_TREE.md`. **Round 4 (entry 116, owner rules, abilities proposals):** one main per run (spikes, shell, cleanser or plague) with carriers gated by it; leech and spores return as supports; seven finals (Pandemic, Blight, Leviathan, Mirror, Spear, Bastion, Garden) each change the group's formation and add a right-click ability; main+main and main+support pairs give hyper-mutations with their own duplicate abilities.

**Developer views (owner):** Y cycles nothing → a faint icon per active buff/debuff on the left → icons plus a full panel. Holding Tab labels the icons.

**Open questions (asked one at a time)**
- Final strengths and balance of all effects.

### Boss (owner, 2026-12-02)
**Confirmed**
- Appears once 5000 points are banked. Very large, slow, stomps as it nears. It kills everything it touches, gaining a little health and size.
- Once it is on the player's screen it has found them: it circles slowly at the screen's edge, follows the player's movement (trailing, faster when they are faster), so it cannot simply be outrun. It is drawn in front of everything.
- It buds minions when it eats and whenever all its minions are killed. Each bud shrinks it, so in the end the player can absorb it.
- Minions vary in size (often larger than the player), chase and hurt the player, and kill duplicates. Duplicates swarm minions to kill them.
- B spawns it for testing.

**Proposals:** at full speed, quick collision warnings (an arc on the player's cell and a mark at the threat) for dangers about to be hit; all boss numbers.

**Open questions:** what happens after the boss is absorbed; how the 5000-point boss fits with the 1000-point stage goal outside the endless edition.

### Ending and transition into HUNT
- After the final cycle, the player clicks for one last reorganization.
- The cell-to-fish transformation happens only in the final animation, while the camera zooms outward from the microscopic world into the ocean.
- **Proposed:** The final cell rapidly divides into many small cells that flow together into a fish silhouette as the camera pulls back, then the fish takes its first stroke.
- Nothing from ORIGIN carries over into HUNT. Every player starts HUNT with the same fish.

### Open questions
- Exact number of cycles and growth thresholds.
- Nutrient design: types, spawning, and density.
- Can the player absorb smaller enemy cells?
- What happens if a larger enemy reaches the main cell?
- Exact visual cues for hunger, drifting, and reorganization readiness.

---

## Stage 2 — HUNT

**Scale:** Ocean.  
**Visible self:** A fish.  
**Length:** About 15 minutes.  
**Pressure:** Moderate; introduces predators and active abilities.
**View (owner request, 2026-12-02):** seen from the side, with the surface at the top (the fish can leap out and falls back in) and the seabed at the bottom (sand, coral, kelp).

### Core loop
- Swim using the shared handling.
- Hunt prey to grow or evolve.
- Avoid predators and environmental threats.
- Gain or improve abilities as the fish evolves.

### Failure
- Taking enough damage or being eaten causes **regression**.
- Regression removes one evolution step at a time, never a cascade.
- A brief recovery window follows a regression, so the player cannot be knocked down several steps in quick succession.
- Health is shown on the fish itself through its vibrancy, not a bar.

### Ability direction
The fish gains abilities over the stage, and they grow stronger as it evolves. Mouse buttons may complement movement, but controls stay simple and movement-led. Abilities should preserve momentum and the feeling of swimming, never feel like unrelated action-game buttons or teleportation.

Possible abilities (not locked): a speed burst or charge; a dodge or evasive maneuver; a hunting action for faster or larger prey; improved awareness of nearby prey or predators.

**Confirmed (2026-12-02):** abilities may push the fish beyond what the shared handling allows (for example a speed burst), as a push added on top of normal swimming. The shared handling model itself stays unchanged.

### Transition into BREATHE (direction)
Following the cross-stage rule, HUNT ends with a player-chosen moment and an outward zoom: from the ocean out to the whole planet. The flow then moves from swimming life to the light that feeds all life.

### Open questions
- Which abilities are included, and how are they activated?
- What determines evolution and ability upgrades?
- How does the player balance hunting against avoiding predators?
- What is the final player-chosen moment that ends HUNT?
- HUNT should own "predators and survival" so it does not repeat ORIGIN's threats. How does it feel distinct?

---

## Stage 3 — BREATHE

**Scale:** Planet.  
**Visible self:** Sunlight moving over the globe.  
**Length:** About 5 minutes.  
**Pressure:** None. BREATHE is a visual prologue to CIVILIZATION.

### Core loop
- Earth is a prominent 3D globe with a relatively fixed camera.
- The globe rotates beneath or in response to the player's movement. Gameplay is conceptually 2D: the player navigates a surface mapped onto a sphere.
- Wherever the sunlight passes, vegetation grows and stays. The vegetation is BREATHE's permanent trace.
- Continue until Earth is visibly covered with life.

### Connection to CIVILIZATION
The vegetation the player plants **carries into CIVILIZATION** and becomes the map that civilization grows on. BREATHE quietly has the player draw the board for the next stage.

### Tone
A calm moment after HUNT: visually rewarding and relaxing, with no threats, resource management, or objectives beyond restoring the planet.

### Open questions
- Exact coverage threshold for completion.
- How the cross-stage ending rule applies, since BREATHE and CIVILIZATION share a globe and there is no outward zoom between them.

---

## Stage 4 — CIVILIZATION

**Scale:** Planet (the same globe as BREATHE).  
**Visible self:** A soft warm glow.  
**Length:** About 15 minutes.  
**Pressure:** Real strategic challenge, kept lightweight.

### Visible self
- A soft warm glow always marks the flow, even over ocean or barren land. The glow also shows the sunlight supply (see below).
- Development happens within the glow's radius, so the player recognizes themselves by where life is happening.
- Buildings light up as the flow passes, then settle into a steady light. On the night side of the globe, the player's path becomes a trail of lit cities.
- No depth-of-field or focus effect. A subtle brightness lift around the flow may be used if needed.

### Development
- Development appears **wherever the flow moves**, the same way plants do in BREATHE.
- **Speed determines what is built:** moving fast lays roads and connections; moving slowly or lingering grows settlements, and lingering longer grows villages into towns and cities.
- Development only takes root on vegetation. Crossing ocean or barren land leaves nothing.

### Resources and stability
- Resources are **vegetation plus one or two terrain features** visible on the map (for example, water). Never in a menu.
- **Cities consume nearby vegetation.** Concentrating development in one area turns it grey, and it stops supporting growth. Spreading out and connecting with roads keeps civilization healthy.
- The player can overdevelop areas and starve the vegetation.

### Restoring vegetation
- **Holding a mouse button** switches the flow back to BREATHE's sunlight, regrowing vegetation on damaged land. Releasing it switches back to development.
- Restoring is slow or limited, so it recovers from mistakes rather than erasing them. The glow dims as the sunlight supply is used and slowly recovers.
- This replaces any option of resetting back to BREATHE.

### The rocket
- Early in the stage, a launch site appears in one of the player's cities.
- **Connected, healthy cities near resources fuel the rocket's construction.** Strained or starved areas contribute little or nothing.
- The rocket is visibly built in stages: scaffolding, frame, body, finished rocket. The rocket itself is the progress indicator.
- When it is complete, the rocket flashes, and a pulsing red glint on the globe's edge points to it if it is out of view.
- The player clicks the rocket to launch it. The camera follows it outward into EXPANSION.

### Open questions
- Which one or two terrain features to use besides vegetation.
- How limited the sunlight supply is, and how fast it recovers.
- How harsh overdevelopment is: do greyed areas slowly recover on their own, or can cities decay and collapse?
- Where the launch site appears and how it is chosen.
- How the player learns the speed-based development rule without text.

---

## Stage 5 — EXPANSION

**Scale:** Galaxy.  
**Visible self:** A star.  
**Length:** About 15–20 minutes.  
**Pressure:** The most demanding stage.

### Core loop direction
- Navigate a dangerous, dying galaxy.
- Restore dying stars.
- **Restored stars stay lit behind the player**, forming a permanent constellation that traces their path across the galaxy.
- **Progress constantly decays**, and the player must actively maintain the galaxy. EXPANSION is about tending, not just dodging.

### Decay and maintenance
- Decay is visible: restored stars slowly dim.
- **Connected constellations slow or stop decay.** The shape the player builds is what protects the galaxy.
- **Milestones lock in a progress floor.** Locked stars stop flickering and burn steady. Progress can dip but never collapse below the floor.

### Possible mechanics (exploratory)
- **Gravity:** massive objects pull on the flow's path.
- **Black holes:** dangerous zones of strong pull.
- **Supernovas:** expanding shockwaves as timed hazards.
- **Stellar energy:** gathered and spent to restore stars.

Choose a small number of mechanics that interact well. Difficulty should come from understanding a dynamic environment, not from filling the screen with hazards.

### Open questions
- What is the central restoration action?
- How is energy collected or spent, if at all?
- Which hazards are essential, and how do they interact with the shared handling?
- How fast does decay run, and how is the difficulty curve kept fair over 15–20 minutes?
- What is the completion condition and the final player-chosen moment before ALONE?

---

## Stage 6 — ALONE

**Scale:** Nowhere.  
**Visible self:** The trail and the shapes it creates.  
**Length:** Endless, until the player chooses to leave.  
**Pressure:** None.

### Core loop
- The player moves through a clean white void.
- The trail left by movement creates colourful abstract shapes. The shapes are the trace of the player's path, not objects to collect or avoid.
- No enemies, objectives, timers, score, or forced progression.

### Tone
Eerie, but very open. Inspired by SB-129: the void is free and playful, with a quiet strangeness underneath. It should not feel purely serene.

### Audio
- Likely no music. The absence of music after an hour of it is part of the effect.
- **Proposed:** Keep faint sounds tied to movement, such as a soft tone as shapes form and an echo that lingers a little too long, so the silence feels intentional rather than broken. Test against total silence.

### Visual direction
Keep it simple. The appeal comes from the relationship between movement and the evolving trail. Avoid clutter or additional systems.

---

## 5. Visual direction across the game

- The stages never share one generic glowing orb as the player character.
- ORIGIN reads clearly as biological cells with visible internal structures.
- HUNT reads clearly as a fish in an aquatic environment.
- BREATHE and CIVILIZATION use the same recognizable Earth globe: sunlight restoring vegetation, then a warm glow leaving lit cities.
- EXPANSION features a star as the player form, with a constellation of restored stars.
- ALONE is a white void where the trail creates simple, colourful abstract shapes.
- Visual change in the player and the world is the main way to communicate progress.

## 6. Scope and technical notes

- Build and tune the shared handling before building stage content.
- Prototype ORIGIN's grow, divide, hold-together, and reorganize loop early. It is the first test of whether the concept works.
- Do not simulate biology, city planning, or astrophysics in unnecessary detail.
- Prefer procedural visuals and behaviour where they deliver the effect efficiently.
- Keep BREATHE and ALONE deliberately simple.
- Keep CIVILIZATION strategic but not a city-builder: one action (move), one main resource (vegetation), and a few readable rules.
- Make EXPANSION challenging through a few interacting mechanics, not a pile of unrelated hazards.
- **Technical risk:** The rotating 3D globe used by BREATHE and CIVILIZATION will likely be much easier with WebGL than with plain Canvas 2D. A dedicated technical spike is recommended before Earth-chapter production. Any rendering library would be discussed and approved before it is adopted.
