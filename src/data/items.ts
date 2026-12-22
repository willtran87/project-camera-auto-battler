import type { ItemDef, TraitId } from './types';

/** Kit that is handed out. */
export const ITEMS: ItemDef[] = [
  { id: 'speedlight', name: 'Speedlight', text: '+25% ability power and 15 starting exposure.' },
  { id: 'grip', name: 'Battery grip', text: '+30% attack speed.' },
  { id: 'tripod', name: 'Tripod', text: "+250 health. Can't be stunned." },
  { id: 'tele', name: 'Tele zoom', text: '+2 range and 12% attack.' },
  { id: 'uvfilter', name: 'UV filter', text: '+45 coating and 150 health.' },
  { id: 'raincover', name: 'Rain cover', text: '+45 armor and 150 health.' },
  { id: 'sdcard', name: 'Fast memory card', text: '+25 starting exposure, and 5 more exposure per attack.' },
  { id: 'nifty', name: 'Nifty fifty', text: '+20% attack and 25% crit chance.' },
  { id: 'strap', name: 'Neck strap', text: '+12% attack. Heals for 20% of the damage it deals.' },
  { id: 'cloth', name: 'Lens cloth', text: 'Heals 2.5% of max health every second.' },
];

/** Kit made by putting two particular pieces on the same camera. Each counts as one piece. */
export const PRO_ITEMS: ItemDef[] = [
  { id: 'ringflash', name: 'Ring flash', from: ['speedlight', 'sdcard'], text: '+45% ability power and 40 starting exposure. Gets 25 exposure back after each ability.' },
  { id: 'beautydish', name: 'Beauty dish', from: ['speedlight', 'tele'], text: '+50% ability power and 2 range. Abilities ignore half the target\'s coating.' },
  { id: 'motorwinder', name: 'Motor winder', from: ['grip', 'nifty'], text: '+45% attack speed, 20% attack and 25% crit chance. Every third attack lands twice.' },
  { id: 'dualslot', name: 'Dual card slots', from: ['grip', 'sdcard'], text: '+45% attack speed, 25 starting exposure, and 10 more exposure per attack.' },
  { id: 'carbontripod', name: 'Carbon tripod', from: ['tripod', 'raincover'], text: "+500 health and 55 armor. Can't be stunned. Starts with a shield worth 25% of max health." },
  { id: 'sandbag', name: 'Sandbag', from: ['tripod', 'cloth'], text: "+500 health. Can't be stunned. Heals 3% of max health a second, doubled below half health." },
  { id: 'housing', name: 'Weather housing', from: ['uvfilter', 'raincover'], text: '+75 armor, 75 coating and 350 health.' },
  { id: 'polariser', name: 'Polariser', from: ['uvfilter', 'speedlight'], text: '+55 coating, 200 health and 30% ability power. Bounces back 35% of flash damage.' },
  { id: 'cineprime', name: 'Cine prime', from: ['tele', 'nifty'], text: '+2 range, 40% attack and 30% crit chance. Crits hit 40% harder.' },
  { id: 'luckystrap', name: 'Lucky strap', from: ['strap', 'nifty'], text: '+35% attack and 30% crit chance. Heals for 35% of the damage it deals.' },
  { id: 'monopod', name: 'Monopod', from: ['strap', 'tripod'], text: '+350 health and 20% attack. Once a battle it survives a knockout with 35% health.' },
  { id: 'backupdrive', name: 'Backup drive', from: ['cloth', 'sdcard'], text: '+30 starting exposure and 200 health. Using its ability heals your whole team for 7% of max health.' },
];

/** Kit that makes a camera count as something it isn't. It joins up with nothing. */
export const CONVERSIONS: ItemDef[] = [
  { id: 'mirrorbox', name: 'Mirror box', gives: 'slr', text: 'The camera also counts as an SLR. +200 health.' },
  { id: 'digiback', name: 'Digital back', gives: 'medium', text: 'The camera also counts as Medium format. +15% attack.' },
  { id: 'helmet', name: 'Helmet mount', gives: 'action', text: 'The camera also counts as Action. +25 armor and coating.' },
  { id: 'propellers', name: 'Clip-on propellers', gives: 'drone', text: 'The camera also counts as a Drone. +15% attack speed.' },
  { id: 'cinecage', name: 'Cine cage', gives: 'cinema', text: 'The camera also counts as Cinema. +15% ability power.' },
  { id: 'instantback', name: 'Instant back', gives: 'instant', text: 'The camera also counts as Instant. +150 health.' },
  { id: 'reddot', name: 'Red dot sticker', gives: 'leeka', text: 'The camera also counts as a Leeka. Nobody will notice. +10% attack.' },
  { id: 'leakytape', name: 'Leaky tape', gives: 'toy', text: 'The camera also counts as a Toy. +10% crit chance.' },
];

export const ALL_ITEMS = [...ITEMS, ...PRO_ITEMS, ...CONVERSIONS];
export const ITEM_BY_ID: Record<string, ItemDef> = Object.fromEntries(ALL_ITEMS.map((i) => [i.id, i]));
export const MAX_ITEMS = 3;

/** What two pieces make together, if anything. */
export function recipe(a: string, b: string): string | null {
  return PRO_ITEMS.find(({ from }) => (from![0] === a && from![1] === b) || (from![0] === b && from![1] === a))?.id ?? null;
}

/** What a piece turns the camera wearing it into, if anything. */
export const givenBy = (items: readonly string[]): TraitId[] => items.flatMap((i) => ITEM_BY_ID[i]?.gives ?? []);

/** Everything a piece can be part of, as [other piece, result]. */
export const recipesWith = (id: string) =>
  PRO_ITEMS.filter((i) => i.from!.includes(id)).map((i) => ({ other: i.from![0] === id ? i.from![1] : i.from![0], makes: i }));
