import type { ChoiceDef, ClassId, TraitId } from './types';

/**
 * Assignments: jobs that change the rules for everyone at the table for as long as a roll of paper lasts. You choose
 * which one the lobby shoots, so pick the one that suits your team better than theirs.
 */
export interface AssignmentDef extends ChoiceDef {
  /** The same in a few words, for the call sheet beside the table. */
  short: string;
  /** Which set the job takes place on, and the light it is shot in. */
  set: SetId;
  mood: MoodId;
}
export type SetId = 'studio' | 'street' | 'beach' | 'moon' | 'concert' | 'safari';
export type MoodId = 'day' | 'golden' | 'dusk' | 'night' | 'storm' | 'space' | 'gig' | 'savanna';

export const ASSIGNMENTS: AssignmentDef[] = [
  { id: 'golden', name: 'Golden hour', short: '50% faster exposure, 15% more damage taken', set: 'beach', mood: 'golden', text: 'Everyone gains exposure 50% faster, and takes 15% more damage.' },
  { id: 'rain', name: 'Rain check', short: '+40 armor, +10% health', set: 'street', mood: 'storm', text: 'Every camera gains 40 armor and 10% health. Slower, tougher battles.' },
  { id: 'battery', name: 'Low battery', short: '30% slower attacks, 45% harder hits', set: 'street', mood: 'dusk', text: 'Attacks are 30% slower but hit 45% harder.' },
  { id: 'carpet', name: 'Red carpet', short: '4 and 5 gold cameras +20%', set: 'studio', mood: 'night', text: 'Cameras that cost 4 or 5 gold have 20% more health and attack.' },
  { id: 'streetday', name: 'Street day', short: 'Everyone dodges 15%', set: 'street', mood: 'day', text: 'Every camera dodges 15% of attacks.' },
  { id: 'budget', name: 'Tight budget', short: 'New slides cost 1. Pay is 1 less', set: 'studio', mood: 'day', text: 'New slides cost 1 gold. Everyone earns 1 gold less a round.' },
  { id: 'wedding', name: 'Big wedding', short: 'One more camera, 50% more healing', set: 'beach', mood: 'day', text: 'Healing and shields are 50% stronger, and everyone may field one more camera.' },
  { id: 'sports', name: 'Sports day', short: '30% faster attacks', set: 'studio', mood: 'day', text: 'Every camera attacks 30% faster.' },
  { id: 'museum', name: 'No flash, please', short: 'Abilities -35%, attacks +20%', set: 'studio', mood: 'dusk', text: 'Abilities deal 35% less damage. Attacks deal 20% more.' },
  { id: 'exposure', name: 'Long exposure', short: 'Abilities +30%, early overtime', set: 'moon', mood: 'space', text: 'Abilities deal 30% more damage. Overtime starts after 14 seconds.' },
  { id: 'lowgrav', name: 'Moon landing', short: 'Everyone leaps at the start', set: 'moon', mood: 'space', text: 'Every camera leaps into the enemy half when the battle starts.' },
  { id: 'schoolrun', name: 'School photos', short: 'One-star cameras +35%', set: 'studio', mood: 'golden', text: 'One-star cameras have 35% more health and attack.' },
  { id: 'encore', name: 'Encore', short: 'First one down gets back up', set: 'concert', mood: 'gig', text: 'The first camera knocked out on each side gets back up with 60% of its health.' },
  { id: 'soundcheck', name: 'Sound check', short: 'The bass drops every 6 seconds', set: 'concert', mood: 'gig', text: 'Every 6 seconds the bass drops, and everyone attacks 70% faster for 2 seconds.' },
  { id: 'bigfive', name: 'The big five', short: 'Two and three stars +20%', set: 'safari', mood: 'savanna', text: 'Cameras with two or three stars have 20% more health and attack.' },
  { id: 'waterhole', name: 'Watering hole', short: 'Everyone heals 2% a second', set: 'safari', mood: 'savanna', text: 'Every camera heals 2% of its max health a second.' },
];
export const ASSIGNMENT_BY_ID: Record<string, AssignmentDef> = Object.fromEntries(ASSIGNMENTS.map((a) => [a.id, a]));

/** Perks: three big choices that last the whole run and belong to one photographer. */
export interface PerkDef extends ChoiceDef {
  short: string;
  /** A trait whose cameras also count towards another. */
  also?: [TraitId, ClassId];
  /** Extra health and attack for those cameras, before and after improving it. */
  grow?: [number, number];
  /** The improved version, on offer later in the run. */
  two: { text: string; short: string };
}
export const PERKS: PerkDef[] = [
  { id: 'crop', name: 'Crop factor', short: 'Mirrorless are also Compact, +10%', text: 'Your Mirrorless cameras also count as Compact, and have 10% more health and attack.', also: ['mirrorless', 'compact'], grow: [0.1, 0.25],
    two: { text: 'Your Mirrorless cameras also count as Compact, and have 25% more health and attack.', short: 'Mirrorless are also Compact, +25%' } },
  { id: 'filmback', name: 'Film back', short: 'SLRs are also Medium format, +10%', text: 'Your SLRs also count as Medium format, and have 10% more health and attack.', also: ['slr', 'medium'], grow: [0.1, 0.25],
    two: { text: 'Your SLRs also count as Medium format, and have 25% more health and attack.', short: 'SLRs are also Medium format, +25%' } },
  { id: 'pocket', name: 'Pocketable', short: 'Action are also Compact', text: 'Your Action cameras also count as Compact.', also: ['action', 'compact'], grow: [0, 0.1],
    two: { text: 'Your Action cameras also count as Compact, and have 10% more health and attack.', short: 'Action are also Compact, +10%' } },
  { id: 'party', name: 'Party camera', short: 'Toys and Webcams are also Instant', text: 'Your Toy and Webcam cameras also count as Instant.',
    two: { text: 'Your Toy and Webcam cameras also count as Instant, and have 20% more health and attack.', short: 'Toys and Webcams are also Instant, +20%' } },
  { id: 'wide', name: 'Wide angle', short: 'One more camera, all 8% weaker', text: 'Field one more camera than your level allows. Your cameras have 8% less health and attack.',
    two: { text: 'Field two more cameras than your level allows. Your cameras have 12% less health and attack.', short: 'Two more cameras, all 12% weaker' } },
  { id: 'bulk', name: 'Bulk order', short: '6 slides, 2 more gold a round', text: 'Your light table shows 6 slides instead of 5, and you earn 2 more gold a round.',
    two: { text: 'Your light table shows 6 slides instead of 5, and you earn 5 more gold a round.', short: '6 slides, 5 more gold a round' } },
  { id: 'savings', name: 'Savings plan', short: 'Interest for every 5 gold', text: 'Earn 1 interest for every 5 gold you keep instead of 10, up to 8.',
    two: { text: 'Earn 1 interest for every 4 gold you keep instead of 10, up to 12.', short: 'Interest for every 4 gold' } },
  { id: 'freeroll', name: 'Sample pack', short: '2 free lots of slides', text: 'Your first two lots of new slides each round are free.',
    two: { text: 'Your first four lots of new slides each round are free.', short: '4 free lots of slides' } },
  { id: 'preroll', name: 'Pre-roll', short: '+20 starting exposure', text: 'Your cameras start battles with 20 more exposure.',
    two: { text: 'Your cameras start battles with 45 more exposure.', short: '+45 starting exposure' } },
  { id: 'vintage', name: 'Vintage charm', short: '1 and 2 gold cameras +20%', text: 'Your 1 and 2 gold cameras have 20% more health and attack.',
    two: { text: 'Your 1 and 2 gold cameras have 40% more health and attack.', short: '1 and 2 gold cameras +40%' } },
  { id: 'hero', name: 'Hero shot', short: 'Your best camera +40%', text: 'Your most expensive, highest-starred camera has 40% more health and attack.',
    two: { text: 'Your most expensive, highest-starred camera has 80% more health and attack.', short: 'Your best camera +80%' } },
  { id: 'insured', name: 'Gear insurance', short: 'Lose a quarter less health', text: 'You lose a quarter less health when you are beaten.',
    two: { text: 'You lose half as much health when you are beaten.', short: 'Lose half as much health' } },
  { id: 'agency', name: 'Agency work', short: '1 gold for every 2 traits', text: 'Earn 1 more gold a round for every 2 traits you have switched on, rounded up.',
    two: { text: 'Earn 1 more gold a round for every trait you have switched on.', short: '1 gold for every trait' } },
  { id: 'kitbag', name: 'Kit bag', short: 'Two pieces of kit, once', text: 'Take two random pieces of kit now.',
    two: { text: 'Take a random piece of combined kit now.', short: 'Combined kit, once' } },
  { id: 'darkroom', name: 'Darkroom', short: 'Heal 1.5% a second', text: 'Your cameras heal 1.5% of max health a second.',
    two: { text: 'Your cameras heal 3.5% of max health a second.', short: 'Heal 3.5% a second' } },
  { id: 'contact', name: 'Contact sheet', short: '4% faster for each trait', text: 'Your cameras attack 4% faster for every trait you have switched on.',
    two: { text: 'Your cameras attack 8% faster for every trait you have switched on.', short: '8% faster for each trait' } },
];
/** An improved perk is written as its id with a plus. */
export const improved = (id: string) => `${id}+`;
export const perkBase = (id: string) => id.replace('+', '');
/** Every perk by id, with the improved ones as cards of their own. */
export const PERK_BY_ID: Record<string, PerkDef> = Object.fromEntries(PERKS.flatMap((p) => [
  [p.id, p], [improved(p.id), { ...p, id: improved(p.id), name: `${p.name} Mark II`, ...p.two }],
]));
/** 0 without the perk, 1 with it, 2 once it has been improved. */
export const perkRank = (perks: readonly string[], id: string): 0 | 1 | 2 => (perks.includes(improved(id)) ? 2 : perks.includes(id) ? 1 : 0);

/** Harder tiers, in the order they stack up. Reached by winning on Manual. */
export const PUSH: ChoiceDef[] = [
  { id: 'push1', name: 'Manual +1', text: 'Rivals start with 6 more gold.' },
  { id: 'push2', name: 'Manual +2', text: 'You start with 80 health.' },
  { id: 'push3', name: 'Manual +3', text: 'Your interest stops at 3 gold a round.' },
  { id: 'push4', name: 'Manual +4', text: 'Rival cameras have 8% more health and attack.' },
  { id: 'push5', name: 'Manual +5', text: 'You choose from two pieces of kit instead of three.' },
];

/** Hidden bonuses for particular duos. The game keeps them to itself until you find one. */
export interface PairDef extends ChoiceDef {
  a: string;
  b: string;
}
export const PAIRS: PairDef[] = [
  { id: 'rivals', a: 'aewon', b: 'eff3', name: 'Old rivals', text: 'Both attack 30% faster, trying to outdo each other.' },
  { id: 'legends', a: 'emm6', b: 'six7', name: 'Street legends', text: 'Both gain 30% crit chance.' },
  { id: 'moonwalk', a: 'seeem500', b: 'coolpicks', name: 'Moonwalkers', text: 'Both start with 40 more exposure.' },
  { id: 'party', a: 'onestepp', b: 'instacks', name: 'Life of the party', text: 'Both heal and shield 50% more.' },
  { id: 'disposable', a: 'funsavior', b: 'quiksnapp', name: 'Return for processing', text: 'Both survive their first knockout with 30% health.' },
  { id: 'airsea', a: 'karmah', b: 'tuff', name: 'Air and sea', text: 'Both take 20% less damage.' },
  { id: 'filmcrew', a: 'komoodo', b: 'fxtree', name: 'Second unit', text: 'Both have 30% more ability power.' },
  { id: 'callfromhome', a: 'see920', b: 'eyetoi', name: 'Working from home', text: 'Both have 35% more health.' },
  { id: 'grandparents', a: 'brownee', b: 'superate', name: 'Family archive', text: 'Both have 25% more health and attack.' },
  { id: 'heavy', a: 'twentybye', b: 'geefx', name: 'Heavy lifting', text: 'Both have 60 more armor and coating.' },
];
export const pairsIn = (ids: Iterable<string>) => {
  const have = new Set(ids);
  return PAIRS.filter((p) => have.has(p.a) && have.has(p.b));
};
