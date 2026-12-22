export const pad = (n: number, w = 2) => String(n).padStart(w, '0');
/** Digits over a dimmed "all segments on" ghost, like a real top-plate display. */
export const lcd = (value: string) => `<span class="lcd-digits" data-ghost="${value.replace(/\d/g, '8')}">${value}</span>`;
export const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 10 > 3 || (n % 100 > 10 && n % 100 < 14) ? 0 : n % 10]}`;
/** Which controller buttons stand for a key: on an Xbox-style controller, and on a PlayStation one. */
const PAD: Record<string, [string, string]> = {
  Space: ['Menu', 'Options'], D: ['Y', 'Triangle'], F: ['RB', 'R1'], E: ['X', 'Square'], Z: ['LB', 'L1'], Esc: ['B', 'Circle'], Enter: ['A', 'Cross'], Stick: ['Left stick', 'Left stick'],
};
/** A key to press. With a controller in hand it names the button instead. */
export const kbd = (k: string) => `<kbd ${PAD[k] ? `data-pad="${PAD[k][0]}" data-ps="${PAD[k][1]}"` : ''}>${k}</kbd>`;
/** Names can come from a friend's code, so they never go into the page as markup. */
export const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
