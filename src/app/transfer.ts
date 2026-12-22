/** Taking progress along to another browser or computer, as a file. */
import { get, put } from './store';

const KEYS = ['autofocus.run', 'autofocus.run-prints', 'autofocus.prefs', 'autofocus.profile', 'autofocus.prints', 'autofocus.test'];

export interface Copy {
  at: number;
  data: Record<string, string>;
}

export const makeCopy = (now = Date.now()) => JSON.stringify({ game: 'autofocus', version: 1, at: now, data: Object.fromEntries(KEYS.map((k) => [k, get(k)]).filter(([, v]) => v !== null)) });

/** Nothing the game keeps has these in it, so a file that does has been meddled with, and they could end up in the page. */
const MARKUP = /[<>"]/;
const plain = (key: string, v: unknown) => {
  if (MARKUP.test(key)) throw new Error('Not a name the game uses');
  return typeof v === 'string' ? v.replace(/[<>"]/g, '') : v;
};

/** Read a copy back, or null if it isn't one. What is in it is checked again when the game loads it. */
export function readCopy(text: string): Copy | null {
  try {
    const c = JSON.parse(text);
    if (c?.game !== 'autofocus' || c.version !== 1 || typeof c.at !== 'number' || !Number.isFinite(c.at) || typeof c.data !== 'object' || !c.data) return null;
    const data: Record<string, string> = {};
    for (const k of KEYS) {
      const v = c.data[k];
      if (v === undefined) continue;
      if (typeof v !== 'string') return null;
      data[k] = JSON.stringify(JSON.parse(v, plain));
    }
    return Object.keys(data).length ? { at: c.at, data } : null;
  } catch {
    return null;
  }
}

/** Replace everything with a copy. If it doesn't all fit, what was here stays. */
export function useCopy(copy: Copy): boolean {
  const before = KEYS.map((k) => [k, get(k)] as const);
  for (const k of KEYS) localStorage.removeItem(k);
  if (Object.entries(copy.data).every(([k, v]) => put(k, v))) return true;
  for (const [k, v] of before) {
    localStorage.removeItem(k);
    if (v !== null) put(k, v);
  }
  return false;
}

/** Hand a file to the player. */
export function download(name: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
