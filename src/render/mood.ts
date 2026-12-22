import { ASSIGNMENT_BY_ID } from '../data/choices';
import type { MoodId, SetId } from '../data/choices';

/** The light a round is shot in. */
export interface Mood {
  key: string;
  keyPower: number;
  from: [number, number, number];
  fill: string;
  fillPower: number;
  sky: string;
  skyPower: number;
  /** Strength of the reflections in glass and metal. */
  shine: number;
  /** Colour of the room beyond the set. */
  back: string;
}

const day: Mood = { key: '#fff3e0', keyPower: 2.15, from: [-8, 15, 7], fill: '#dbe8ff', fillPower: 0.75, sky: '#ffffff', skyPower: 0.3, shine: 0.46, back: '#2c343c' };
export const MOODS: Record<MoodId | 'morning', Mood> = {
  day,
  morning: { ...day, key: '#ffe9cc', keyPower: 1.95, from: [-12, 11, 6], fill: '#cfe2ff', fillPower: 0.9, back: '#35404a' },
  golden: { ...day, key: '#ffc684', keyPower: 2.35, from: [-13, 9, 5], fill: '#cdbcff', fillPower: 0.6, sky: '#ffe9d0', shine: 0.4, back: '#4b3a33' },
  dusk: { ...day, key: '#ffab86', keyPower: 1.7, from: [12, 9, 4], fill: '#8b9cff', fillPower: 0.95, sky: '#c9c2ff', shine: 0.34, back: '#2d2c46' },
  night: { ...day, key: '#d6e1ff', keyPower: 1.55, from: [-4, 16, 5], fill: '#7c88ff', fillPower: 0.6, sky: '#aab6ff', shine: 0.3, back: '#141826' },
  storm: { ...day, key: '#dce8f0', keyPower: 1.5, from: [-5, 16, 6], fill: '#a9c3d8', fillPower: 0.95, sky: '#d7e4ec', shine: 0.42, back: '#3a454e' },
  space: { ...day, key: '#ffffff', keyPower: 2.5, from: [-10, 12, 6], fill: '#6f87ff', fillPower: 0.5, sky: '#b9c4ff', skyPower: 0.22, shine: 0.3, back: '#06070c' },
  gig: { ...day, key: '#ffd4ee', keyPower: 1.85, from: [-3, 16, 6], fill: '#7d6bff', fillPower: 1.05, sky: '#cfb4ff', skyPower: 0.34, shine: 0.42, back: '#1d1430' },
  savanna: { ...day, key: '#ffd9a0', keyPower: 2.35, from: [-12, 12, 6], fill: '#e4d2ff', fillPower: 0.65, sky: '#fff0d6', skyPower: 0.34, shine: 0.42, back: '#6b4a34' },
};

/** Where and in what light a round takes place. Without a job on, the day passes in the studio. */
export function sceneFor(round: number, assignment: string | null): { set: SetId; mood: keyof typeof MOODS } {
  const third = (round - 1) % 3;
  const a = assignment ? ASSIGNMENT_BY_ID[assignment] : null;
  if (!a) return { set: 'studio', mood: (['morning', 'day', 'golden'] as const)[third] };
  if (a.mood === 'day') return { set: a.set, mood: (['morning', 'day', 'golden'] as const)[third] };
  return { set: a.set, mood: a.mood };
}
