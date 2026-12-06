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
