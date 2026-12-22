/** Getting to know one camera. Points come from fielding it, winning with it and its knockouts. */
export interface Finish {
  id: string;
  name: string;
  colour: string;
}
export interface MasteryLevel {
  name: string;
  points: number;
  /** Finish it unlocks, for this camera only. */
  finish: Finish;
}
export const MASTERY: MasteryLevel[] = [
  { name: 'Broken in', points: 10, finish: { id: 'own-brass', name: 'Worn to the brass', colour: '#f2c98a' } },
  { name: 'Trusted', points: 40, finish: { id: 'own-midnight', name: 'Midnight', colour: '#8f9fe0' } },
  { name: 'Second nature', points: 100, finish: { id: 'own-mint', name: 'Mint condition', colour: '#9ff0cf' } },
  { name: 'Yours', points: 200, finish: { id: 'own-platinum', name: 'Signed platinum', colour: '#dfe9ff' } },
];
export const OWN_FINISHES: Record<string, Finish> = Object.fromEntries(MASTERY.map((m) => [m.finish.id, m.finish]));

/** Battles fielded, battles won, knockouts. */
export type Tally = [number, number, number];
export const pointsOf = ([battles, won, kills]: Tally) => battles + won + Math.floor(kills / 2);
export const levelOf = (points: number) => MASTERY.filter((m) => points >= m.points).length;
