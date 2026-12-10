/**
 * Hyper-mutation levels (gameplay update 2; owner 2026-12-09): each hyper-mutation levels up to 3 as the group's
 * duplicates carrying it make kills (leaves and plain duplicates do not level). Each level is a small stat
 * boost chosen per hyper (strength, range, cooldown, size of the effect), and shows as one more ring round the
 * hyper in the DNA tree. Pure data: a step multiplies config values, so the rules themselves stay untouched.
 * Thresholds and every number are proposals.
 */
import type { HyperAbility } from './Mutations.js';
import type { OriginConfig } from './OriginConfig.js';

type Key = { [K in keyof OriginConfig]: OriginConfig[K] extends number ? K : never }[keyof OriginConfig];
export interface LevelStep {
  /** What this level does, in words. */
  text: string;
  mul: Partial<Record<Key, number>>;
}
const up = (text: string, key: Key, by: number): LevelStep => ({ text, mul: { [key]: by } });
const down = (text: string, key: Key, by = 0.7): LevelStep => ({ text, mul: { [key]: by } });

export const HYPER_LEVELS: Partial<Record<HyperAbility, readonly [LevelStep, LevelStep, LevelStep]>> = {
  quills: [up('reaches 25% further', 'quillRange', 1.25), up('shrinks 40% more', 'quillShrink', 1.4), down('fires 30% faster', 'quillCooldown')],
  wall: [up('senses hunters 30% further', 'wallSense', 1.3), up('holds 30% longer', 'wallTime', 1.3), down('ready again 35% sooner', 'wallCooldown', 0.65)],
  sanctuary: [up('aura 25% wider', 'hyperAura', 1.25), up('aura 25% wider', 'hyperAura', 1.25), up('aura 25% wider', 'hyperAura', 1.25)],
  dawn: [up('reach 20% wider', 'hyperAura', 1.2), up('pulls 50% faster', 'haloPull', 1.5), up('reach 25% wider', 'hyperAura', 1.25)],
  lance: [up('reach 25% further', 'lanceReach', 1.25), up('reach 25% further', 'lanceReach', 1.25), up('reach 25% further', 'lanceReach', 1.25)],
  mantle: [up('keeps toxins 25% further off', 'mantleRange', 1.25), up('keeps toxins 25% further off', 'mantleRange', 1.25), up('keeps toxins 25% further off', 'mantleRange', 1.25)],
  vaccine: [up('immunity lasts 30% longer', 'vaccineTime', 1.3), down('ready 30% sooner', 'vaccineCooldown'), up('immunity lasts 40% longer', 'vaccineTime', 1.4)],
  serum: [down('cures 25% more often', 'serumCooldown', 0.75), down('cures 25% more often', 'serumCooldown', 0.75), down('cures 20% more often', 'serumCooldown', 0.8)],
  beacon: [up('draws from 25% further', 'beaconRange', 1.25), up('pulls 40% harder', 'beaconPull', 1.4), up('draws from 30% further', 'beaconRange', 1.3)],
  phage: [up('drains 30% faster', 'phageDrain', 1.3), up('feeds 40% more', 'phageFeed', 1.4), up('drains 40% faster', 'phageDrain', 1.4)],
  inoculum: [down('puffs 25% sooner', 'inoculumCooldown', 0.75), up('withers 40% harder', 'inoculumShrink', 1.4), down('puffs 30% sooner', 'inoculumCooldown')],
  whirl: [up('senses 25% further', 'sirenSense', 1.25), up('whirlpool lasts 30% longer', 'whirlTime', 1.3), down('ready 30% sooner', 'sirenCooldown')],
  lure: [up('40% more spores', 'fireflyCount', 1.4), up('spores last 30% longer', 'baitTime', 1.3), down('ready 30% sooner', 'fireflyCooldown')],
  wisp: [up('seeks 30% further', 'wispRange', 1.3), up('drains 30% faster', 'wispDrain', 1.3), up('feeds 40% more', 'wispFeed', 1.4)],
  net: [up('holds 30% longer', 'netHold', 1.3), down('ready 30% sooner', 'netCooldown'), up('holds 30% longer', 'netHold', 1.3)],
  strangle: [up('drains 30% faster', 'strangleDrain', 1.3), up('holds 30% longer', 'strangleHold', 1.3), down('ready 30% sooner', 'strangleCooldown')],
  ride: [up('drains 30% faster', 'rideDrain', 1.3), up('feeds 40% more', 'rideFeed', 1.4), up('drains 30% faster', 'rideDrain', 1.3)],
  tick: [up('jumps 30% further', 'tickJump', 1.3), up('bleeds 30% longer', 'bleedTime', 1.3), up('jumps 30% further', 'tickJump', 1.3)],
  puff: [up('senses 25% further', 'puffSense', 1.25), up('bursts 30% harder', 'puffBurst', 1.3), down('ready 30% sooner', 'puffCooldown')],
  decoy: [up('decoy lasts 30% longer', 'decoyTime', 1.3), down('ready 30% sooner', 'decoyCooldown'), up('decoy lasts 30% longer', 'decoyTime', 1.3)],
  cling: [up('shrinks 30% faster', 'clingShrink', 1.3), up('shrinks 30% faster', 'clingShrink', 1.3), up('shrinks 30% faster', 'clingShrink', 1.3)],
  latch: [up('drains 30% faster', 'latchDrain', 1.3), up('feeds 40% more', 'latchFeed', 1.4), up('drains 30% faster', 'latchDrain', 1.3)],
  bleed: [up('bleeds 30% longer', 'bleedTime', 1.3), up('bleeds 30% longer', 'bleedTime', 1.3), up('bleeds 30% longer', 'bleedTime', 1.3)],
  clamp: [up('holds 30% longer', 'clampTime', 1.3), up('drains 40% faster', 'clampDrain', 1.4), down('ready 30% sooner', 'clampCooldown')],
  baitPoison: [up('senses 30% further', 'baitSense', 1.3), up('spores last 30% longer', 'baitTime', 1.3), down('ready 30% sooner', 'baitCooldown')],
  baitConvert: [up('senses 30% further', 'baitSense', 1.3), up('spores last 30% longer', 'baitTime', 1.3), down('ready 30% sooner', 'baitCooldown')],
  hoard: [up('draws hunters from 25% further', 'pearlLure', 1.25), up('draws hunters from 25% further', 'pearlLure', 1.25), up('draws hunters from 25% further', 'pearlLure', 1.25)],
  reef: [up('shares armour 30% faster', 'reefRate', 1.3), up('reach 25% wider', 'hyperAura', 1.25), up('shares armour 40% faster', 'reefRate', 1.4)],
  burrs: [up('bursts into 4 spiked spores', 'burrSpores', 1.35), up('bursts into 5 spiked spores', 'burrSpores', 1.25), up('bursts into 6 spiked spores', 'burrSpores', 1.2)],
  filter: [up('reach 25% wider', 'hyperAura', 1.25), up('reach 25% wider', 'hyperAura', 1.25), up('reach 25% wider', 'hyperAura', 1.25)],
  drain: [up('drains 40% faster', 'hiveDrain', 1.4), up('drains 40% faster', 'hiveDrain', 1.4), up('drains 40% faster', 'hiveDrain', 1.4)],
  rabid: [down('attacks 25% more often', 'rabidCooldown', 0.75), down('attacks 25% more often', 'rabidCooldown', 0.75), down('attacks 25% more often', 'rabidCooldown', 0.75)],
  ravage: [up('every 3rd birth withers instead of every 2nd', 'ravageEvery', 1.5), up('every 4th birth withers', 'ravageEvery', 1.34), up('every 5th birth withers', 'ravageEvery', 1.25)],
  picky: [up('attacks enemies up to 15% bigger than it', 'pickyRatio', 1.15), up('attacks enemies up to 30% bigger than it', 'pickyRatio', 1.15), up('attacks enemies up to 50% bigger than it', 'pickyRatio', 1.15)],
  mend: [up('evens out 40% faster', 'mendRate', 1.4), up('reach 25% wider', 'hyperAura', 1.25), up('evens out 50% faster', 'mendRate', 1.5)],
  outbreak: [up('spreads 40% faster', 'infectSpread', 1.4), up('spreads across 30% wider gaps', 'infectGap', 1.3), up('spreads 40% faster', 'infectSpread', 1.4)],
};

/** Every kill needed for level 1, 2 and 3 is in the config (`hyperLevelKills`). */
export function levelFor(kills: number, thresholds: readonly number[]): number {
  let level = 0;
  for (const t of thresholds) if (kills >= t) level++;
  return Math.min(3, level);
}

/** What each of a hyper's three levels does (for the MORE page), empty if it has none. */
export function levelList(ability: HyperAbility | undefined): string[] {
  const steps = ability ? HYPER_LEVELS[ability] : undefined;
  return steps ? steps.map((s) => s.text.charAt(0).toUpperCase() + s.text.slice(1)) : [];
}

/** The combined multiplier on each config key at a level. */
export function levelMuls(ability: HyperAbility, level: number): Partial<Record<Key, number>> {
  const out: Partial<Record<Key, number>> = {};
  const steps = HYPER_LEVELS[ability];
  if (!steps) return out;
  for (let i = 0; i < Math.min(3, level); i++) for (const [k, m] of Object.entries(steps[i]!.mul) as [Key, number][]) out[k] = (out[k] ?? 1) * m;
  return out;
}
