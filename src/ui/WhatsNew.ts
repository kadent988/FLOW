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
