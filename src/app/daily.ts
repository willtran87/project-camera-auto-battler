import { locale } from '../ui/words';
/** The daily shoot: the same rivals, slides and offers for everyone, new at midnight UTC. */
export const today = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

export function dailySeed(date: string): number {
  let h = 2166136261;
  for (const c of `autofocus ${date}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 1;
}

export const niceDate = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString(locale(), { day: 'numeric', month: 'long', timeZone: 'UTC' });
