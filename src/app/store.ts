/** Everything the game remembers is in the browser's own storage. This is the only way in, so that a tab that has been taken over from can stop writing. */
let closed = false;

/** Keep something. False if there was no room, or this tab may not write any more. */
export function put(key: string, value: string): boolean {
  if (closed) return false;
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export const get = (key: string) => localStorage.getItem(key);

export function drop(key: string) {
  if (!closed) localStorage.removeItem(key);
}

/** From now on this tab only reads. */
export const closeStore = () => void (closed = true);
