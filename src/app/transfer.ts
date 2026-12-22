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
export const download = (name: string, text: string, type = 'application/json') => hand(name, new Blob([text], { type }));

/** Save a picture, or offer it to other apps where that is how things are done. */
export async function savePicture(c: HTMLCanvasElement, name: string): Promise<boolean> {
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
  if (!blob) return false;
  const file = new File([blob], name, { type: blob.type });
  if (matchMedia('(hover: none)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (e) {
      // Closing the list of apps isn't a reason to save it after all.
      if ((e as Error).name === 'AbortError') return false;
    }
  }
  hand(name, blob);
  return true;
}

function hand(name: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
