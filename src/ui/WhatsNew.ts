/**
 * What's new in each version (owner 2026-12-05, log entry 119): clicking the version number on the title
 * screen or in the pause menu shows this. Newest first. Every update raises the version in package.json
 * and adds an entry here (see CLAUDE.md, "Versions"). Short, plain lines for the player.
 */
export interface VersionNotes {
  version: string;
  date: string;
  title: string;
  notes: string[];
}

export const WHATS_NEW: readonly VersionNotes[] = [
  {
    version: '0.55.1',
    date: '2026-12-08',
    title: 'Centred studio, intro ends in black',
    notes: [
      'The Ticky Studios title is in the middle of the screen.',
      'The ORIGIN intro fades out into black.',
      'Each hyper-mutation makes up half of your main cell look: with one, the other half is still your own look; with two, they share it.',
    ],
  },
  {
    version: '0.55.0',
    date: '2026-12-08',
    title: 'Growing big',
    notes: [
      'The bigger your main cell gets, the closer your duplicates keep to it, so a big group stays together.',
      'A big main cell swims a little slower (at most a quarter slower).',
      'A big main cell looks like one calm drop of liquid: its lumps are gentler and its edge is smooth, without the kinks it sometimes showed.',
      'Your main cell can weigh at most 10,000.',
      'Before its final hybrid, your main cell takes on its hyper-mutations: their colours, and the full shape and parts of the newest one.',
    ],
  },
  {
    version: '0.54.3',
    date: '2026-12-08',
    title: 'Printed intro, Background by default',
    notes: [
      'The microscope intro at the start of ORIGIN is printed in blue ink on paper in every look.',
      'Background is now the default look for new players (a saved choice is kept).',
    ],
  },
  {
    version: '0.54.2',
    date: '2026-12-08',
    title: 'Liquid in motion, printed intro',
    notes: [
      'Moving fast, a duplicate no longer stretches: its liquid is pushed instead, the front pressed flat against the water, the sides swept back and a soft tail trailing behind.',
      'In the Cyanotype look, the microscope intro at the start of ORIGIN is printed too: blue ink on paper, and the dark at its end is the paper.',
    ],
  },
  {
    version: '0.54.1',
    date: '2026-12-08',
    title: 'Smoother cells at speed',
    notes: [
      'A duplicate moving fast now stretches into a rounded drop instead of a long pointed shape, and its edge stays calm instead of turning lumpy.',
      'Parts inside a duplicate now follow its body as it is really drawn, stretch and ripples included, so spores, ticks and the rest stay inside while it moves.',
    ],
  },
  {
    version: '0.54.0',
    date: '2026-12-08',
    title: 'Infected, innards, lab carriers',
    notes: [
      'Infected enemies: Outbreak duplicates infect what they touch, and Pandemic still does. Infected enemies boil, pass it to enemies touching them (twice as fast while an Outbreak lives), then die and come back as your plague duplicates.',
      'The parts inside a duplicate now always stay inside its body, whatever its shape (Clam, Cocoon, Vaccine, the leech and spores pairs, the Antibody pairs and more).',
      'Lab: a carrier can now carry any mutation you pick, hyper-mutations and toxic ones included.',
    ],
  },
  {
    version: '0.53.0',
    date: '2026-12-08',
    title: 'Enemy states',
    notes: [
      'Enemies in a clump are Gathered: small chevrons press in on them, and they move slower. Puffball bursts on them.',
      'Harpoon and Clam crack an enemy open: Exposed enemies shed plates and take twice the damage from drains and Quils for a few seconds.',
      'Held enemies now show strands pinning them, and bleeding enemies leave a trail of drops, so every state reads by shape and not only colour.',
    ],
  },
  {
    version: '0.52.0',
    date: '2026-12-08',
    title: 'Support pairs get abilities',
    notes: [
      'Every hyper-mutation made of two supports now has a small ability of its own, on top of what both supports do.',
      'Lumen keeps the Umbra from making the level fully dark. Siren opens a whirlpool that drags enemies into a clump. Firefly launches glowing lures away from the group.',
      'Wisp drains bleeding enemies from a distance. Weaver strings a net to linked duplicates that holds what crosses it. Strangler drains held enemies.',
      'Mycelium sprouts spores where a linked duplicate falls. Lamprey rides bleeding enemies. Tick makes the next enemy bleed after a kill. Puffball bursts on a clump of enemies.',
    ],
  },
  {
    version: '0.51.0',
    date: '2026-12-08',
    title: 'Mutation cards say more',
    notes: [
      'A hyper-mutation card now shows the two mutations that made it (Glow + Spikes).',
      'MORE opens a larger page: a fuller description and every number it changes.',
      'In a run, right click opens MORE (left click still goes on). On the Lineage page, click the MORE button.',
    ],
  },
  {
    version: '0.50.1',
    date: '2026-12-08',
    title: 'A simpler lab Group page',
    notes: [
      'The lab Group page is three steps: pick a mutation, the group, the DNA. Each pick shows one short line, with its effects folded away.',
      'The DNA shows as slots that fill: four leaves, two hyper-mutations, the final. Building a final is folded away until you need it.',
      'Infect 2 shows only for a toxic pick, and the carrier of the picked leaf moved to the World page.',
    ],
  },
  {
    version: '0.50.0',
    date: '2026-12-08',
    title: 'Same start size, new lab',
    notes: [
      'After the opening you are the starting size again, the same as in the lab. The practice reorganize no longer keeps the mass of the tutorial group.',
      'The lab is redesigned: four pages (Group, World, Info, Tools), one picker for every mutation and hyper-mutation with one card, and cleaner buttons.',
      'Duplicates made in the lab are born out of your cell like a real division, each with its own mass, so hyper-mutations come out bigger.',
      'Old lab tools are gone: the old looks switch, the help for retired mutations, and a few buttons nobody needed.',
    ],
  },
  {
    version: '0.49.1',
    date: '2026-12-08',
    title: 'Faster start',
    notes: [
      'The game starts much faster: the title covers paint in about a tenth of the time, one at a time, instead of holding up the title for several seconds.',
    ],
  },
  {
    version: '0.49.0',
    date: '2026-12-08',
    title: 'Gameplay update, part two: the Antibody pairs',
    notes: [
      'Vaccine (cleanser and Antibody): when a toxic enemy comes near, the duplicates around it are immune for a while.',
      'Serum (two Antibody): every so often one infected duplicate in your group is cured.',
      'Beacon (glow and Antibody): draws toxic enemies away from your group into one clump.',
      'Filter (tendrils and Antibody): duplicates near it cannot be infected.',
      'Phage (leech and Antibody): drains toxic enemies it touches to death, and the group feeds on them.',
      'Inoculum (spores and Antibody): now and then a spore puff cures an infected duplicate near it and withers a toxic enemy.',
    ],
  },
  {
    version: '0.48.0',
    date: '2026-12-08',
    title: 'Mass thresholds',
    notes: [
      'A reorganize now keeps the mass of your duplicates: your main cell becomes as heavy as the whole group, and that is the new top of its range. The world, the background and the enemies stay as they are.',
      'Grow the whole group past a mass threshold and the big change comes: the world rescales around you, the background and the enemies move on. Each threshold is a little higher than the last.',
      'One threshold at most per reorganize, so a huge group cannot skip past several changes at once.',
      'You start with room for 50 duplicates, 25 more with every threshold, up to 250.',
      'Duplicates grow a little bigger as you do.',
      'You can reorganize without a mutation again.',
      'The lab shows the group mass, the threshold and the era under Group.',
    ],
  },
  {
    version: '0.47.0',
    date: '2026-12-08',
    title: 'Gameplay update, part one: Antibody',
    notes: [
      'Fewer enemies, and slower ones: prey and hunters are about half as common and move about a quarter slower, so each meeting is clearer.',
      'A new support mutation, Antibody: its duplicates push toxic enemies away.',
      'Spikes and Antibody make Lancet, which kills a toxic enemy at a touch and is never infected by one.',
      'Shell and Antibody make Mantle, a membrane toxic enemies cannot come close to.',
      'Antibody also pairs with cleanser (Vaccine) and with every support (Serum, Beacon, Filter, Phage, Inoculum).',
      'Harpoon now holds the enemy it clings to in place, and Quils aims for held enemies first and hits them twice as hard.',
      'The lab has a Spawning switch under World: natural fills the world as in a real run (enemies, carriers, zones, currents, hunger), off brings back the quiet lab.',
      'After a reorganize the group and the food clump at once, with no visible merging.',
      'Catching plague now turns every mutation into plague and every hyper-mutation into Outbreak, in your DNA and across your group.',
      'The lab has Unlock all under Tools > Discoveries, which fills the lineage with every mutation, hyper-mutation and final form.',
      'Hyper-mutation duplicates are bigger: 1.8 times the mass of a plain duplicate.',
      'You can see Quils shoot: a pale needle flies to its target and sprays where it lands.',
      'Hyper-mutation insides stay inside the body (Outbreak grows its daughters within, no more buds outside).',
      'In Cyanotype, cells leak a line of liquid ink that thins when fast, pools when slow and dries away, instead of a trail of dots.',
      'Tendril threads sag and sway, and fade with distance, instead of straight wires.',
      'The lineage shows every mutation, hyper-mutation and support pair as its real model.',
      'The Cyanotype ink trail is softer and more liquid: it is never cut off behind you, and disperses quickly into the water.',
      'The line to a hungry duplicate only shows while it is on screen.',
      'Fixed the Cyanotype ink trail slowly darkening the longer you played.',
      'Duplicates now keep the mix of your DNA when they divide: a hybrid births its two hyper-mutations about evenly, and Outbreak no longer takes over the whole group.',
      'The opening tutorial is a little slower: each pop-up stays up longer, and the steps come more gently.',
      'On the main menu every stage is monotone until you hover over it, and the tops of the columns are Cyanotype blue.',
      'Fixed little lines appearing behind the cells when swimming at full speed.',
      'A left click draws your duplicates a little closer together for a moment.',
      'Only a duplicate wandering off hungry shows a line back to you; frenzy duplicates never do.',
      'Quils shoots further (10 of its own widths, was 6).',
      'Every hyper-mutation has its own model: a body shape, colour and parts of its own, drawn from its two mutations. Pairs of two supports get one generated from their parents.',
      'Antibody duplicates wear small Y marks round their rim.',
    ],
  },
  {
    version: '0.46.0',
    date: '2026-12-08',
    title: 'A bigger reorganize, and a new Cyanotype',
    notes: [
      'Reorganizing now bursts: a white-hot core, light rays turning outward, and a shockwave that runs past the edge of the screen.',
      'Your first reorganize brings up a card explaining DNA.',
      'The opening help has a heading and a line saying why, in a softer style.',
      'The Ticky Studios logo stays a little longer, with STUDIOS smaller, on a grainy, softly lit page.',
      'Cyanotype now colours things by what they are: your cells red, prey blue, food black, hunters and giants dark brown, carriers violet with the colour of their mutation, toxic things green.',
      'In Cyanotype the background prints lightly enough to see its shapes; dark water is a slightly darker blue and toxic water slightly green.',
      'Cyanotype no longer copies the whole screen every frame; each stage draws it directly, which is lighter on the computer.',
      'In Cyanotype every cell is a drop of ink: darker where it pooled at the edge, paler and mottled inside, bleeding softly into the paper and leaving drips of ink behind it as it moves. Food is a small ragged drop too.',
      'Cyanotype cells are now watercolour blots: a pale wash of colour, a deep pool of ink settled off-centre with a feathered edge, a dried tide line round the rim, and fine granulation, each kind in its own ink.',
      'In Cyanotype the cells, food and drips are now printed into the paper instead of sitting on top of it: the background shows through them and their edges soak in, so the whole stage reads as one picture.',
      'FLOW.exe keeps hold of the mouse while you play, so it can no longer slip onto a second monitor; it takes it back by itself after you switch away.',
      'Lineage keeps only completed generations, the runs that reached a final hybrid, and the Mutations page says Hyper-mutations.',
    ],
  },
  {
    version: '0.45.0',
    date: '2026-12-08',
    title: 'Three styles',
    notes: [
      'The Cyanotype switch in Settings is now a Style choice: Normal, Background or Cyanotype. Click the row to move to the next one.',
      'Background keeps the game as it is and prints only the background, subtly: the water in ORIGIN prints in deep blue ink, ALONE on a faintly stained cyanotype sheet.',
      'Cyanotype now keeps the colours of your mutations, in a muted printed tone, and the water is a lighter wash so creatures stand out.',
      'In Cyanotype, dark water prints as a heavy ink wash and toxic water in brown ink on tea-toned paper.',
      'The border round the print is much thinner.',
    ],
  },
  {
    version: '0.44.0',
    date: '2026-12-08',
    title: 'Cyanotype mode',
    notes: [
      'A new Cyanotype switch in Settings prints ORIGIN and ALONE like the title covers: blue ink on cream paper, patchy and grainy, with a brushed edge.',
      'Warm colours, like food in ORIGIN, print in a second rust ink.',
    ],
  },
  {
    version: '0.43.0',
    date: '2026-12-08',
    title: 'Room to breathe',
    notes: [
      'ORIGIN is far less crowded: fewer prey, hunters, carriers, toxic cells and traps, spaced out from each other, and food in fewer, bigger patches.',
      'Some hunters now sit in the middle of a patch of food. Worth it, if you can deal with them.',
      'Soft rippling light drifts through the water, tiny particles float at different depths, and the water round your cell is a little brighter.',
      'The starting water is emptier and fills in as you grow; the background now fades gently into the next one.',
      'Eating makes your cell gulp, and quick bites climb a little scale. Giants darken and tremble as their time runs out.',
    ],
  },
  {
    version: '0.42.0',
    date: '2026-12-08',
    title: 'ALONE, again',
    notes: [
      'ALONE is new again: moving scatters shapes of every kind and size around you, flying out and settling where they land.',
      'You start on a random colour; click to change it.',
      'The grid and the pale copies are gone. Hold to fold the drawing away still works.',
      'The studio logo shows at launch. The title bar is gone and FLOW is a little smaller; stages you cannot play yet are greyed out.',
    ],
  },
  {
    version: '0.41.0',
    date: '2026-12-08',
    title: 'ALONE: the grid',
    notes: [
      'ALONE is redrawn as a grid: moving fills the cells you cross with small flat squares on an almost white page.',
      'How fast you move picks the colour and your direction shifts it; crossing an old square makes it a little deeper.',
      'Now and then a pale, incomplete copy of something you drew turns up somewhere else.',
      'Hold to fold: the whole drawing shrinks to one square, the first cell of the next one.',
      'The words, symbols and old shapes are gone, and the music slowly thins the longer you stay.',
    ],
  },
  {
    version: '0.40.0',
    date: '2026-12-07',
    title: 'One set of covers',
    notes: ['The title screen keeps only the cyanotype covers; the switch is gone.', 'Pointing at a cover now brings it into a tilted depth of field: sharp around its red mark, softer and slightly split further away.', 'The FLOW title sits on a black bar across the top.'],
  },
  {
    version: '0.39.0',
    date: '2026-12-07',
    title: 'New cyanotype covers',
    notes: ['New cyanotype covers for HUNT, BREATHE, CIVILIZATION and EXPANSION, and a small red triangle on ALONE.', 'Covers no longer zoom in when you point at them; they soften slightly instead.'],
  },
  {
    version: '0.38.0',
    date: '2026-12-07',
    title: 'Cyanotype covers',
    notes: ['A second set of stage covers, in blue ink on paper like an old cyanotype print.', 'A button in the bottom-left corner of the title screen switches between the two sets.', 'The FLOW title at the top is smaller.'],
  },
  {
    version: '0.37.0',
    date: '2026-12-07',
    title: 'Stage covers',
    notes: ['Each stage on the title screen now has its own vintage-print cover, grey until you point at it.'],
  },
  {
    version: '0.36.0',
    date: '2026-12-07',
    title: 'Origin: big enemies fight back',
    notes: [
      'Giants and prey too big to eat now have a time limit, shown as a ring. Run out and they throw your duplicates off, wither two, grow and heal.',
      'The antidote is a cell again, with a small cross on it.',
      'Shorter words and fainter lines in the opening.',
      'The title screen no longer has a line under each stage.',
    ],
  },
  {
    version: '0.35.0',
    date: '2026-12-07',
    title: 'Origin: a clearer opening',
    notes: [
      'The opening now shows lines and a few words for what to do, and holds you still while a hunter or toxic cell comes for your duplicate.',
      'New lesson: a toxic cell poisons your duplicate, and an antidote cures it.',
      'The antidote has a new look: a medicine capsule with a cross.',
      'The new title screen is here too.',
    ],
  },
  {
    version: '0.34.0',
    date: '2026-12-07',
    title: 'Origin: a mutation first',
    notes: [
      'You can only reorganize once your duplicates carry a mutation. Dull genes are gone.',
      'After a new mutation card, the mutant duplicate pulses and its slot lights in the DNA tree.',
    ],
  },
  {
    version: '0.33.1',
    date: '2026-12-07',
    title: 'Origin: carrier and trap sizes',
    notes: [
      'Carriers left small by a reorganize now wither, and full-sized ones take their place.',
      'Toxic traps are much smaller.',
    ],
  },
  {
    version: '0.33.0',
    date: '2026-12-07',
    title: 'Lineage: the mutations page',
    notes: [
      'The Discovered tab is now called Mutations, with final hybrids at the bottom.',
      'Click any mutation to open its card, with its model and a short description.',
      'Names and headings now shrink to fit, so no text overlaps.',
      'A shorter description for Plague.',
    ],
  },
  {
    version: '0.32.0',
    date: '2026-12-07',
    title: 'Origin: the world you outgrow',
    notes: [
      'After a reorganize, food and enemies stay the size they were, so they are now small beside you.',
      'The ones too small gather into clumps, and nothing new appears on screen while the view pulls back.',
      'A new mutation card shows what the mutation looks like.',
    ],
  },
  {
    version: '0.31.0',
    date: '2026-12-07',
    title: 'Origin: what you find',
    notes: [
      'The first time you get a new mutation, the game pauses and tells you what it does. Click to go on.',
      'The Lineage page has a Discovered tab that starts empty and fills as you find things.',
    ],
  },
  {
    version: '0.30.1',
    date: '2026-12-07',
    title: 'Origin: visible growth',
    notes: [
      'While the camera pulls back after a reorganize, food and enemies now swell, so you can see them grow.',
      'Nothing small shrinks away at a reorganize any more.',
    ],
  },
  {
    version: '0.30.0',
    date: '2026-12-07',
    title: 'Origin: the world grows with you',
    notes: [
      'After a reorganize, the camera pulls back out as it used to.',
      'Food, prey and enemies around you now grow while it does, so nothing shrinks on screen.',
      'Food that was too small no longer withers away; it grows into the new sizes instead.',
    ],
  },
  {
    version: '0.29.0',
    date: '2026-12-07',
    title: 'Origin: growing into a bigger world',
    notes: [
      'Each reorganize, enemies grow the most, prey a bit less and food only a little.',
      'When you reorganize, the view pulls back and then comes in again, so you see the world grow around you.',
      'No boss comes at the last reorganize for now.',
      'The "What’s new" card now fits all of its text.',
    ],
  },
  {
    version: '0.28.0',
    date: '2026-12-07',
    title: 'Origin: the world grows with every reorganize',
    notes: [
      'The reorganize in the opening no longer writes DNA. Your first leaf comes from your first reorganize after it.',
      'Every reorganize, food, prey, hunters and carriers get bigger compared to you, so each tier is a little more dangerous.',
      'After the first reorganize, things spawn at two sizes: the new tier and the one before it.',
      'Food too small for either size withers away after a reorganize.',
    ],
  },
  {
    version: '0.27.0',
    date: '2026-12-07',
    title: 'Origin: sizes that make sense, and calmer backgrounds',
    notes: [
      'Everything that spawns now has its own size range, the same compared to you all game: food is small, prey a little bigger, hunters up to a bit bigger than you, carriers and giants much bigger.',
      'You start a little smaller, and so do your duplicates.',
      'No more swarms of huge things after you reorganize: as you grow, the world grows with you.',
      'The backgrounds are back to the soft, out-of-focus pours, with larger and larger living things appearing in them as you grow.',
      'Calmer, greyer background colours and more dust drifting in the water, so the game stands out.',
    ],
  },
  {
    version: '0.26.0',
    date: '2026-12-07',
    title: 'Origin: giants, and a new world every tier',
    notes: [
      'Big enemies are giants now. They drift instead of hunting: surround one with your duplicates and it shrinks until it withers.',
      'Hunters are the ones that chase you, and they no longer grow giant-sized.',
      'Every reorganize takes you somewhere new: a biofilm, an algae garden, silt, plant cells, open water, then the deep. Creatures from the next size up are painted into each place.',
      'Toxic water no longer infects your duplicates just for being in it.',
      'The boss is now the same size compared to you every time.',
    ],
  },
  {
    version: '0.25.0',
    date: '2026-12-07',
    title: 'Origin: the boss, and the end of Origin',
    notes: [
      'The boss now comes at the last tier, the same size every run, no matter how big you are.',
      'A thin ring of notches around the boss shows how much fight it has left. Each notch goes as it buds itself smaller.',
      'Beat the boss and Origin can end: your group is ready, and the last reorganize is yours to start whenever you choose.',
    ],
  },
  {
    version: '0.24.0',
    date: '2026-12-07',
    title: 'A new title screen',
    notes: [
      'Every stage on the title screen has new art: a living cell in sunlit water, a shoal under the waves, the first shore at dawn, a city at dusk, deep space, and a pen drawing on white paper.',
      'The column you point at opens wider and wakes into colour.',
      'Picking a stage now washes the screen in its colour before it begins.',
    ],
  },
  {
    version: '0.23.0',
    date: '2026-12-07',
    title: 'Origin: a new background every tier',
    notes: [
      'Every reorganize takes you into a new background: new currents of colour, a little deeper and darker each time.',
      'Far behind, blurred, drift the creatures of the next size up. Reorganize and you will meet them.',
    ],
  },
  {
    version: '0.22.1',
    date: '2026-12-07',
    title: 'Origin: mass adds up',
    notes: [
      'Mass is now simply how big something is. Eat something and you gain exactly its mass; swelling after a big meal no longer counts.',
      'A duplicate splitting off takes its mass out of yours, so the two always add up to what you were.',
      'Reorganizing adds up the mass of your whole group: fuse 50 duplicates and you come out far bigger than with 5.',
      'The camera keeps you the same size on screen as the world rescales, then zooms in only very slightly.',
    ],
  },
  {
    version: '0.22.0',
    date: '2026-12-07',
    title: 'Origin: scale tiers',
    notes: [
      'Every reorganize now takes you up a tier: your cells grow, the view pulls back a little, and a bigger class of food and creatures joins the world.',
      'You start among only the smallest food. The world no longer shrinks around you when you reorganize.',
      'Every reorganize now writes to your DNA. With no mutations among your duplicates it writes a dull leaf: alone it makes plain duplicates, paired with a mutation it makes that mutation more often, and two dull leaves make dull grey duplicates that do nothing.',
    ],
  },
  {
    version: '0.21.0',
    date: '2026-12-07',
    title: 'Origin: you grow by what you eat',
    notes: [
      'How much a cell grows now depends on how big its meal was: a prey twice the size of a food speck is worth four of them.',
      'Every cell has a mass range. Eat past the top and new duplicates come out of your own mass, each a random size that never leaves you below your minimum.',
      'A normal meal looks like a cell splitting roughly in half; a big kill can push out several duplicates at once.',
      'A cell visibly swells after a big meal.',
    ],
  },
  {
    version: '0.20.3',
    date: '2026-12-07',
    title: 'Fix',
    notes: ['Closing the pause menu with Esc no longer opens it again straight away.'],
  },
  {
    version: '0.20.2',
    date: '2026-12-07',
    title: 'Fix',
    notes: ['In the pause menu, Esc now goes straight back to the game from Settings or Lineage too.'],
  },
  {
    version: '0.20.1',
    date: '2026-12-07',
    title: 'Fixes',
    notes: [
      'Esc now opens and closes the pause menu with one press each.',
      'The lab\'s hyper-mutation card lists only the effects that actually change something.',
    ],
  },
  {
    version: '0.20.0',
    date: '2026-12-07',
    title: 'Origin: hyper-mutations combine',
    notes: [
      'Hyper-mutations now combine what their two parents do.',
      'Harpoon clings to enemies and shrinks them. Bloodletter\'s bleeding feeds your group. Burr bursts into spiked spores when it dies.',
      'Pearl draws hunters to itself and they bounce off. Coral shares its armour. Clam feeds on the hunter it holds.',
      'Cocoon and Seedbed launch spores that lure enemies: Cocoon\'s kill what eats them, Seedbed\'s turn it into one of yours.',
      'Any healthy mutation with a parasite makes Happy Parasite, which drains enemies. With frenzy it makes Happy Frenzy, which only attacks smaller enemies.',
      'Toxic pairs are nastier: Hive drains its host, Rabid attacks your healthy mutants, Ravager clings to you and withers every other birth.',
    ],
  },
  {
    version: '0.19.0',
    date: '2026-12-07',
    title: 'Origin: new mutation rules',
    notes: [
      'Each mutation in your DNA now makes a quarter of your new duplicates; empty slots make plain ones.',
      'A hyper-mutation makes half of them, and the two mutations that built it are no longer born.',
      'Reorganizing now favours a mutation you do not have yet. You only get the same one again if it is the only kind your duplicates carry.',
    ],
  },
  {
    version: '0.18.0',
    date: '2026-12-05',
    title: 'Alone, drawn',
    notes: [
      'ALONE now looks hand drawn: wobbly ink outlines, crayon shading and grainy paper.',
      'Now and then your trail writes words, numbers and symbols. Clicking scatters symbols too.',
      'Hold the left button: everything you drew folds away until it is one pixel, and that becomes your pen on a fresh page.',
      'ALONE has its own song, "Nowhere": slow, dreamy and toy-like. It grows as your drawing grows.',
    ],
  },
  {
    version: '0.17.0',
    date: '2026-12-05',
    title: 'Alone',
    notes: [
      'ALONE can be played: pick its column on the title screen.',
      'A white void. Moving leaves a trail of coloured shapes that stays: circles when slow, squares when steady, triangles on sharp turns, bars at speed.',
      'Linger to grow a ring where you are. Click to scatter shapes around you.',
      'No music here, only faint tones that echo a little too long.',
    ],
  },
  {
    version: '0.16.0',
    date: '2026-12-05',
    title: 'Hyper-mutations round 5',
    notes: [
      'The lab now shows what every hyper-mutation does, not just the ones with an ability: click any to read it.',
      'Panacea (Cleanser+Cleanser) is now fully immune to infection.',
      'Thornback is now Quils (Spikes+Spikes): it automatically fires at nearby enemies, shrinking them and killing the small ones outright.',
      'Halo (Cleanser+Glow) now draws toxic enemies in and converts what it catches into a duplicate.',
      'Mender (Cleanser+Tendrils) now continuously shares hunger between nearby duplicates instead of a single periodic feed.',
      'New: Happy Parasite and Happy Frenzy tame a toxic support when paired with a healthy main. Hive, Rabid and Ravager are new toxic-pair debuffs.',
      'Plague is not really a main: the Lineage page now shows it in its own colour, last in the list, labelled "special". Catching it at any point turns all your current DNA to plague.',
    ],
  },
  {
    version: '0.15.0',
    date: '2026-12-05',
    title: 'Show FPS',
    notes: ['Settings has a "Show FPS" option: a small frame-rate counter in the corner of the screen.'],
  },
  {
    version: '0.14.0',
    date: '2026-12-05',
    title: 'Dev view',
    notes: [
      'A "Dev view" tool in the lab: a mass number now floats over every body in the world.',
      'Middle click to pause the lab and point at anything for its full detail (hunger, mass, and more).',
      'Developer tools only; nothing here changes the game outside the lab.',
    ],
  },
  {
    version: '0.13.0',
    date: '2026-12-05',
    title: 'Lineage tree',
    notes: [
      'Click the version number to see what is new.',
      'Lineage is now a drawn tree: your generations grow along a stem, and each one shows its DNA as branches.',
      'Point at a gene in the tree to read what it does.',
      'Lineage has an "All genes" page listing every mutation, hyper-mutation and final hybrid (temporary).',
    ],
  },
  {
    version: '0.12.0',
    date: '2026-12-05',
    title: 'New menus',
    notes: [
      'A new title screen: six stages side by side, only ORIGIN open for now.',
      'A small white circle for a cursor.',
      'Hold the left button during the intro to skip it.',
      'Escape opens a pause menu at the side: Resume, Settings, Lineage, Lab, Restart, Main menu.',
      'Lineage keeps your past runs and the genes they wrote.',
    ],
  },
  {
    version: '0.11.0',
    date: '2026-12-05',
    title: 'The mutation tree',
    notes: [
      'One main mutation per run (spikes, shell, cleanser or plague); other carriers appear once it is chosen.',
      'Leech and spores return as supports.',
      'Pairs of mutations bond into 16 hyper-mutations with their own abilities.',
      'Seven final hybrids, each changing how your group moves, with an ability on either mouse button.',
      'Your main cell grows with every reorganize and takes the look of its final hybrid.',
      'No reorganizing after the final hybrid.',
    ],
  },
  {
    version: '0.10.0',
    date: '2026-12-04',
    title: 'Version numbers',
    notes: ['The version now shows on the title screen and in run logs.'],
  },
];

/** The notes for a version string like "v0.13.0" (or the newest when not found). */
export function notesFor(version: string): VersionNotes | null {
  const v = version.replace(/^v/, '');
  return WHATS_NEW.find((n) => n.version === v) ?? WHATS_NEW[0] ?? null;
}
