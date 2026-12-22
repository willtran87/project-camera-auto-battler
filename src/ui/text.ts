import { hintFor } from '../app/keys';
import { locale } from './words';

export const pad = (n: number, w = 2) => String(n).padStart(w, '0');
/** Digits over a dimmed "all segments on" ghost, like a real top-plate display. */
export const lcd = (value: string) => `<span class="lcd-digits" data-ghost="${value.replace(/\d/g, '8')}">${value}</span>`;
export const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 10 > 3 || (n % 100 > 10 && n % 100 < 14) ? 0 : n % 10]}`;
/** A key to press, going by its usual name. Shows what it has been changed to, and with a controller in hand the button instead. */
export const kbd = (usual: string) => {
  const { key, pad } = hintFor(usual);
  return `<kbd ${pad ? `data-pad="${pad[0]}" data-ps="${pad[1]}"` : ''}>${escape(key)}</kbd>`;
};
/** Names can come from a friend's code, so they never go into the page as markup. */
export const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** A day, such as 3 Dec 2026. */
export const nice = (at: number) => new Date(at).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });
