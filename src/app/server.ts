import { get, put } from './store';

/** The game's own server (server/server.mjs), for tables with friends and the daily board. Nothing is sent to it until you ask for either. */
const KEY = 'autofocus.server';

/** Something the server said no to, in words for the player. */
export class Problem extends Error {}

/** An address somebody typed, tidied up. Null if it can't be one. */
export function tidyAddress(text: string): string | null {
  const t = text.trim();
  // Some browsers make something of an address with spaces in it.
  if (!t || /[\s%]/.test(t)) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `${/^(localhost|[\d.]+)(:|\/|$)/i.test(t) ? 'http' : 'https'}://${t}`);
    if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
    return `${u.origin}${u.pathname.replace(/\/*$/, '/')}`;
  } catch {
    return null;
  }
}

export const typedServer = () => tidyAddress(get(KEY) ?? '');
export const useServer = (address: string) => put(KEY, address);

const answers = async (base: string) => {
  try {
    const r = await fetch(`${base}api/hello`, { signal: AbortSignal.timeout(3000), cache: 'no-store' });
    return r.ok && (await r.json())?.autofocus === 1;
  } catch {
    return false;
  }
};

/** Where the server is: the address that was typed, or wherever the game itself came from. Null if neither answers. */
export async function findServer(first?: string | null): Promise<string | null> {
  const own = new URL('.', location.href).href.replace(/[?#].*$/, '');
  for (const base of new Set([first, typedServer(), /^http/.test(own) ? own : null])) if (base && await answers(base)) return base;
  return null;
}

/** Ask for something, or send something along with the question. */
export async function ask(base: string, path: string, body?: object): Promise<Record<string, unknown>> {
  let r: Response;
  let said: Record<string, unknown> | null = null;
  try {
    r = await fetch(`${base}api/${path}`, body ? { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(8000) } : { signal: AbortSignal.timeout(8000), cache: 'no-store' });
    said = await r.json();
  } catch {
    throw new Problem("The server doesn't answer. Check your connection and try again.");
  }
  if (!r.ok || !said) throw new Problem(typeof said?.problem === 'string' ? said.problem.slice(0, 200) : 'The server could not do that.');
  return said;
}
