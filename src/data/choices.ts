import type { ChoiceDef, ClassId, TraitId } from './types';

/**
 * Assignments: jobs that change the rules for everyone at the table for three rounds. You choose
 * which one the lobby shoots, so pick the one that suits your team better than theirs.
 */
export interface AssignmentDef extends ChoiceDef {
  /** Which set the job takes place on, and the light it is shot in. */
  set: SetId;
  mood: MoodId;
}
export type SetId = 'studio' | 'street' | 'beach' | 'moon';
export type MoodId = 'day' | 'golden' | 'dusk' | 'night' | 'storm' | 'space';

export const ASSIGNMENTS: AssignmentDef[] = [
  { id: 'golden', name: 'Golden hour', set: 'beach', mood: 'golden', text: 'Everyone gains exposure 50% faster, and takes 15% more damage.' },
  { id: 'rain', name: 'Rain check', set: 'street', mood: 'storm', text: 'Every camera gains 40 armor and 10% health. Slower, tougher battles.' },
  { id: 'battery', name: 'Low battery', set: 'street', mood: 'dusk', text: 'Attacks are 30% slower but hit 45% harder.' },
  { id: 'carpet', name: 'Red carpet', set: 'studio', mood: 'night', text: 'Cameras that cost 4 or 5 gold have 20% more health and attack.' },
  { id: 'streetday', name: 'Street day', set: 'street', mood: 'day', text: 'Every camera dodges 15% of attacks.' },
  { id: 'budget', name: 'Tight budget', set: 'studio', mood: 'day', text: 'New slides cost 1 gold. Everyone earns 1 gold less a round.' },
  { id: 'wedding', name: 'Big wedding', set: 'beach', mood: 'day', text: 'Healing and shields are 50% stronger, and everyone may field one more camera.' },
  { id: 'sports', name: 'Sports day', set: 'studio', mood: 'day', text: 'Every camera attacks 30% faster.' },
  { id: 'museum', name: 'No flash, please', set: 'studio', mood: 'dusk', text: 'Abilities deal 35% less damage. Attacks deal 20% more.' },
  { id: 'exposure', name: 'Long exposure', set: 'moon', mood: 'space', text: 'Abilities deal 30% more damage. Overtime starts after 14 seconds.' },
  { id: 'lowgrav', name: 'Moon landing', set: 'moon', mood: 'space', text: 'Every camera leaps into the enemy half when the battle starts.' },
  { id: 'schoolrun', name: 'School photos', set: 'studio', mood: 'golden', text: 'One-star cameras have 35% more health and attack.' },
];
export const ASSIGNMENT_BY_ID: Record<string, AssignmentDef> = Object.fromEntries(ASSIGNMENTS.map((a) => [a.id, a]));
/** An assignment lasts as long as a roll of paper. */
export const ASSIGNMENT_ROUNDS = 3;

/** Perks: three big choices that last the whole run and belong to one photographer. */
export const PERKS: (ChoiceDef & { also?: [TraitId, ClassId] })[] = [
  { id: 'crop', name: 'Crop factor', text: 'Your Mirrorless cameras also count as Compact.', also: ['mirrorless', 'compact'] },
  { id: 'filmback', name: 'Film back', text: 'Your SLRs also count as Medium format.', also: ['slr', 'medium'] },
  { id: 'pocket', name: 'Pocketable', text: 'Your Action cameras also count as Compact.', also: ['action', 'compact'] },
  { id: 'party', name: 'Party camera', text: 'Your Toy and Webcam cameras also count as Instant.' },
  { id: 'wide', name: 'Wide angle', text: 'Field one more camera than your level allows.' },
  { id: 'bulk', name: 'Bulk order', text: 'Your light table shows 6 slides instead of 5.' },
  { id: 'savings', name: 'Savings plan', text: 'Earn interest on up to 80 gold instead of 50.' },
  { id: 'freeroll', name: 'Sample pack', text: 'Your first two lots of new slides each round are free.' },
  { id: 'preroll', name: 'Pre-roll', text: 'Your cameras start battles with 15 more exposure.' },
  { id: 'vintage', name: 'Vintage charm', text: 'Your 1 and 2 gold cameras have 22% more health and attack.' },
  { id: 'hero', name: 'Hero shot', text: 'Your most expensive, highest-starred camera has 35% more health and attack.' },
  { id: 'insured', name: 'Gear insurance', text: 'You lose a quarter less health when you are beaten.' },
  { id: 'agency', name: 'Agency work', text: 'Earn 1 more gold a round for every 2 traits you have switched on.' },
  { id: 'kitbag', name: 'Kit bag', text: 'Take two random pieces of kit now.' },
  { id: 'darkroom', name: 'Darkroom', text: 'Your cameras heal 1.5% of max health a second.' },
  { id: 'contact', name: 'Contact sheet', text: 'Your cameras attack 4% faster for every trait you have switched on.' },
];
export const PERK_BY_ID = Object.fromEntries(PERKS.map((p) => [p.id, p]));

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
