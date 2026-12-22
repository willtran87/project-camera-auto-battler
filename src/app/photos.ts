import { get, put } from './store';

/** Prints kept in the album. Small JPEGs, stored in the browser. */
export interface Print {
  id: number;
  at: number;
  caption: string;
  src: string;
}

const ALBUM = 'autofocus.prints';
/** Prints from the run in progress, so that closing the page doesn't lose them. */
const RUN = 'autofocus.run-prints';
export const ALBUM_SIZE = 60;

const read = (key: string): Print[] => {
  try {
    const p = JSON.parse(get(key) ?? '[]') as Print[];
    return Array.isArray(p) ? p.filter((x) => typeof x?.src === 'string' && /^data:image\/[a-z]+;base64,[\w+/=]+$/.test(x.src) && typeof x.caption === 'string' && [x.id, x.at].every(Number.isFinite)) : [];
  } catch {
    return [];
  }
};
export const loadPrints = () => read(ALBUM);
export const loadRunPrints = () => read(RUN);

/** Newest first. When the browser's storage is full, the oldest prints make room. */
export function savePrints(prints: Print[], key = ALBUM): Print[] {
  let keep = prints.slice(0, ALBUM_SIZE);
  for (;;) {
    if (put(key, JSON.stringify(keep)) || !keep.length) return keep;
    keep = keep.slice(0, Math.floor(keep.length * 0.8));
  }
}

export const saveRunPrints = (prints: Print[]) => savePrints(prints, RUN);

export const develop = (c: HTMLCanvasElement) => c.toDataURL('image/jpeg', 0.82);
