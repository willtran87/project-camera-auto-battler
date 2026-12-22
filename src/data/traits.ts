import { PERK_BY_ID, perkBase } from './choices';
import { givenBy } from './items';
import type { TraitDef, TraitId } from './types';
import { unitDef } from './units';

export const TRAITS: Record<TraitId, TraitDef> = {
  cannon: {
    id: 'cannon', name: 'Cannon', kind: 'brand',
    text: 'Cannon attacks fire cannonballs that splash onto enemies next to the target.',
    levels: [{ need: 2, text: '40% splash damage' }, { need: 3, text: '100% splash damage' }, { need: 4, text: '170% splash damage', rare: true }],
  },
  nikkon: {
    id: 'nikkon', name: 'Nikkon', kind: 'brand',
    text: 'Famously sharp glass. Nikkon cameras ignore part of the target\'s armor and coating.',
    levels: [{ need: 2, text: 'Ignore 35%' }, { need: 3, text: 'Ignore 75%' }, { need: 4, text: 'Ignore all of it, and hit 40% harder', rare: true }],
  },
  sonny: {
    id: 'sonny', name: 'Sonny', kind: 'brand',
    text: 'Tracking autofocus. Each Sonny attack makes its next attacks faster, up to 10 times.',
    levels: [{ need: 2, text: '+5% speed per attack' }, { need: 3, text: '+13% speed per attack' }, { need: 4, text: '+32% speed per attack, and no limit', rare: true }],
  },
  fudgifilm: {
    id: 'fudgifilm', name: 'Fudgifilm', kind: 'brand',
    text: 'Everyone loves the colours. Fudgifilm abilities are stronger.',
    levels: [{ need: 2, text: '+25% ability power' }, { need: 3, text: '+90% ability power' }, { need: 4, text: '+200% ability power', rare: true }],
  },
  leeka: {
    id: 'leeka', name: 'Leeka', kind: 'brand',
    text: 'The red dot tax. Leekas hit harder, and winning a round pays out.',
    levels: [{ need: 2, text: '+30% damage, +1 gold per win' }, { need: 3, text: '+75% damage, +2 gold per win', rare: true }],
  },
  hassleblad: {
    id: 'hassleblad', name: 'Hassleblad', kind: 'brand',
    text: 'Been to the moon, ready for anything. Hassleblads start battles partly exposed.',
    levels: [{ need: 2, text: '+45 starting exposure' }, { need: 3, text: 'Start battles fully exposed', rare: true }],
  },
  polaroyd: {
    id: 'polaroyd', name: 'Polaroyd', kind: 'brand',
    text: 'Prints for everyone. All healing and shields on your team are stronger.',
    levels: [{ need: 2, text: '+40% healing and shields' }, { need: 3, text: '+90% healing and shields', rare: true }],
  },
  gobro: {
    id: 'gobro', name: 'GoBro', kind: 'brand',
    text: 'Strapped to a helmet. GoBros can\'t be stunned and bounce damage back at attackers.',
    levels: [{ need: 2, text: 'Reflect 20% of damage taken' }, { need: 3, text: 'Reflect 35% of damage taken', rare: true }],
  },
  redd: {
    id: 'redd', name: 'REDD', kind: 'brand',
    text: 'Modular and very expensive. REDD cameras are bulkier and hit harder with abilities.',
    levels: [{ need: 2, text: '+300 health, +30% ability power' }],
  },
  pentacks: {
    id: 'pentacks', name: 'Pentacks', kind: 'brand',
    text: 'Built like a brick. The first time a Pentacks drops below 40% health it gains a shield.',
    levels: [{ need: 2, text: 'Shield worth 50% of max health' }, { need: 3, text: 'Shield worth 120% of max health', rare: true }],
  },
  olympuss: {
    id: 'olympuss', name: 'Olympuss', kind: 'brand',
    text: 'Weather sealing for the whole team, with extra for the Olympusses.',
    levels: [{ need: 2, text: '+15 armor and coating, +40 for Olympuss' }, { need: 3, text: '+30 armor and coating, +90 for Olympuss', rare: true }],
  },
  slr: {
    id: 'slr', name: 'SLR', kind: 'class',
    text: 'Big mirrors, big bodies. SLRs have more health.',
    levels: [{ need: 2, text: '+25% health' }, { need: 4, text: '+65% health' }, { need: 6, text: '+170% health, and they never flinch: immune to stuns', rare: true }],
  },
  mirrorless: {
    id: 'mirrorless', name: 'Mirrorless', kind: 'class',
    text: 'No mirror to wait for. Mirrorless cameras attack faster.',
    levels: [{ need: 2, text: '+40% attack speed' }, { need: 3, text: '+75% attack speed' }, { need: 4, text: '+125% attack speed', rare: true }],
  },
  compact: {
    id: 'compact', name: 'Compact', kind: 'class',
    text: 'Pocketable. Compacts can dodge attacks completely.',
    levels: [{ need: 2, text: '30% dodge' }, { need: 3, text: '50% dodge' }, { need: 4, text: '70% dodge', rare: true }],
  },
  rangefinder: {
    id: 'rangefinder', name: 'Rangefinder', kind: 'class',
    text: 'Street photographers. Rangefinders always leap behind the enemy team, and crit more often in numbers.',
    levels: [{ need: 2, text: '+30% crit chance' }, { need: 3, text: '+50% crit chance, +40% crit damage' }, { need: 4, text: '+70% crit chance, +90% crit damage', rare: true }],
  },
  medium: {
    id: 'medium', name: 'Medium format', kind: 'class',
    text: 'Bigger film, bigger hits. Medium format cameras deal more damage.',
    levels: [{ need: 2, text: '+25% attack and ability power' }, { need: 4, text: '+60% attack and ability power' }, { need: 5, text: '+110% attack and ability power', rare: true }],
  },
  instant: {
    id: 'instant', name: 'Instant', kind: 'class',
    text: 'Fresh prints keep spirits up. Your whole team heals every 2 seconds.',
    levels: [{ need: 2, text: '2% of max health' }, { need: 3, text: '4% of max health' }, { need: 5, text: '8% of max health', rare: true }],
  },
  action: {
    id: 'action', name: 'Action', kind: 'class',
    text: 'Shockproof. Action cameras take less damage.',
    levels: [{ need: 2, text: '15% less damage' }, { need: 3, text: '30% less damage' }, { need: 4, text: '42% less damage', rare: true }],
  },
  cinema: {
    id: 'cinema', name: 'Cinema', kind: 'class',
    text: 'Always rolling. Cinema cameras gain exposure every second.',
    levels: [{ need: 2, text: '+7 exposure a second' }, { need: 3, text: '+15 exposure a second' }, { need: 5, text: '+21 exposure a second', rare: true }],
  },
  kodakk: {
    id: 'kodakk', name: 'Kodakk', kind: 'brand',
    text: 'You press the button, they do the rest. Whenever a Kodakk is knocked out, your whole team attacks faster for the rest of the battle.',
    levels: [{ need: 2, text: '+18% attack speed each time' }, { need: 3, text: '+32% attack speed each time', rare: true }],
  },
  djeye: {
    id: 'djeye', name: 'DJEye', kind: 'brand',
    text: 'Eyes in the sky. Enemies hit by a DJEye take more damage from everyone for 3 seconds.',
    levels: [{ need: 2, text: '+12% damage taken' }, { need: 3, text: '+28% damage taken', rare: true }],
  },
  loggitek: {
    id: 'loggitek', name: 'Loggitek', kind: 'brand',
    text: 'This meeting could have been an email. Loggitek attacks drain exposure.',
    levels: [{ need: 2, text: 'Drain 8 exposure per attack' }, { need: 3, text: 'Drain 20 exposure per attack', rare: true }],
  },
  drone: {
    id: 'drone', name: 'Drone', kind: 'class',
    text: 'Above it all. Drones take less damage from anyone who has to reach up and hit them.',
    levels: [{ need: 2, text: '20% less from short-range cameras' }, { need: 3, text: '40% less, and drones attack 20% faster' }, { need: 4, text: '70% less, and drones attack 50% faster', rare: true }],
  },
  toy: {
    id: 'toy', name: 'Toy', kind: 'class',
    text: 'Light leaks. Toy camera attacks sometimes come out far stronger than anyone planned.',
    levels: [{ need: 2, text: '20% chance to hit 2.5 times as hard' }, { need: 3, text: '40% chance to hit 2.5 times as hard' }, { need: 4, text: '65% chance to hit 2.5 times as hard', rare: true }],
  },
  webcam: {
    id: 'webcam', name: 'Webcam', kind: 'class',
    text: 'Everyone can see your screen. When a webcam uses its ability, the rest of your team gains exposure.',
    levels: [{ need: 2, text: '+8 exposure' }, { need: 3, text: '+14 exposure' }, { need: 4, text: '+22 exposure', rare: true }],
  },
};

export interface ActiveTrait {
  id: TraitId;
  count: number;
  /** 0 = not active yet, 1 = first breakpoint, and so on. */
  level: number;
}

/** The traits one camera counts towards. Some perks add to them. */
export function traitIds(unitId: string, perks: readonly string[] = [], items: readonly string[] = []): TraitId[] {
  const def = unitDef(unitId);
  const ids: TraitId[] = def.brand ? [def.brand, ...def.classes] : [...def.classes];
  for (const t of givenBy(items)) if (!ids.includes(t)) ids.push(t);
  const add = (from: TraitId, to: TraitId) => { if (ids.includes(from) && !ids.includes(to)) ids.push(to); };
  for (const p of perks) {
    const also = PERK_BY_ID[p]?.also;
    if (also) add(...also);
    if (perkBase(p) === 'party') { add('toy', 'instant'); add('webcam', 'instant'); }
  }
  return ids;
}

/** Counts distinct cameras per trait. Duplicates of the same camera count once. Kit can add to what a camera is. */
export function traitsOf(units: Iterable<string | { id: string; items?: readonly string[] }>, perks: readonly string[] = []): ActiveTrait[] {
  const who = new Map<TraitId, Set<string>>();
  for (const u of units) {
    const [id, items] = typeof u === 'string' ? [u, []] : [u.id, u.items ?? []];
    for (const t of traitIds(id, perks, items)) who.set(t, (who.get(t) ?? new Set()).add(id));
  }
  return [...who].map(([id, set]) => [id, set.size] as const)
    .map(([id, count]) => ({ id, count, level: TRAITS[id].levels.filter((l) => count >= l.need).length }))
    .sort((a, b) => b.level - a.level || b.count - a.count || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
