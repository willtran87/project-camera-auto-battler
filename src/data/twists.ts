import type { ChoiceDef } from './types';

/** Runs with one rule turned upside down, for everyone at the table. A new one is featured every week. */
export const TWISTS: ChoiceDef[] = [
  { id: 'toybox', name: 'Bargain bin', text: 'Only cameras that cost 1 or 2 gold turn up, and there are plenty of them.' },
  { id: 'oldmoney', name: 'Old money', text: 'Everyone starts with 45 gold. Nobody earns interest.' },
  { id: 'twins', name: 'Two for one', text: 'Every camera you buy brings a second one along, as long as there is room.' },
  { id: 'barehands', name: 'No accessories', text: 'There is no kit at all. Everyone gets a perk after round 1 as well.' },
  { id: 'crowd', name: 'Group photo', text: 'Everyone fields two more cameras, from the very first round.' },
  { id: 'fragile', name: 'Handle with care', text: 'Everything hits 80% harder. Battles are over quickly.' },
  { id: 'perky', name: 'Perks of the job', text: 'Perks come twice as often.' },
  { id: 'sponsors', name: 'Sponsored', text: 'Only seven of the brands turn up. Which ones changes from run to run.' },
];
export const TWIST_BY_ID: Record<string, ChoiceDef> = Object.fromEntries(TWISTS.map((t) => [t.id, t]));

const WEEK = 7 * 24 * 3600 * 1000;
/** The same twist and the same run for everybody, from Monday to Sunday. */
export function twistOfWeek(now = Date.now()): { week: number; twist: ChoiceDef; seed: number } {
  // The first day of 1970 was a Thursday.
  const week = Math.floor((now + 3 * 24 * 3600 * 1000) / WEEK);
  return { week, twist: TWISTS[week % TWISTS.length], seed: (Math.imul(week, 0x2c1b3c6d) ^ 0x297a2d39) >>> 0 };
}
