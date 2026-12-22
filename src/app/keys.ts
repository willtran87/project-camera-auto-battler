/** Which key and which controller button does what. Everything else in the game goes by the keys these start out with. */
export type Action = 'fight' | 'reroll' | 'xp' | 'sell' | 'undo' | 'sound' | 'photo';

export interface ActionDef {
  id: Action;
  name: string;
  key: string;
  /** Button number on a controller with the standard layout, if it has one to begin with. */
  pad: number | null;
}
export const ACTIONS: ActionDef[] = [
  { id: 'fight', name: 'Start battle', key: ' ', pad: 9 },
  { id: 'reroll', name: 'New slides', key: 'd', pad: 3 },
  { id: 'xp', name: 'Buy experience', key: 'f', pad: 5 },
  { id: 'sell', name: 'Sell the camera under the pointer', key: 'e', pad: 2 },
  { id: 'undo', name: 'Undo a sale', key: 'z', pad: 4 },
  { id: 'photo', name: 'Photo mode', key: 'p', pad: 8 },
  { id: 'sound', name: 'Sound on or off', key: 'm', pad: null },
];
/** Keys that always mean the same: slides, moving about, choosing, and the way out. */
const FIXED = /^([1-9]|arrow.*|enter|escape|tab|shift|control|alt|meta|altgraph|capslock|dead|process|unidentified|f\d+|contextmenu)$/;
/** A for pressing and B for going back stay where they are, and so does the cross pad. */
const PAD_FIXED = [0, 1, 12, 13, 14, 15];

export type Keys = Partial<Record<Action, string>>;
export type Buttons = Partial<Record<Action, number>>;

export const mayBind = (key: string) => key.length > 0 && !FIXED.test(key.toLowerCase());
export const mayPress = (button: number) => Number.isInteger(button) && button >= 0 && button <= 16 && !PAD_FIXED.includes(button);
export const keyFor = (a: ActionDef, keys: Keys) => keys[a.id] ?? a.key;
export const buttonFor = (a: ActionDef, pad: Buttons) => pad[a.id] ?? a.pad;

/** The key the game knows a pressed key by. Empty for one that has been given away. */
export function meaning(pressed: string, keys: Keys): string {
  const k = pressed.toLowerCase();
  const a = ACTIONS.find((x) => keyFor(x, keys) === k);
  if (a) return a.key;
  return ACTIONS.some((x) => x.key === k) ? '' : k;
}

/** Give a key to something. Whatever had it gets the one that comes free. */
export function bind(id: Action, key: string, keys: Keys): Keys {
  const k = key.toLowerCase();
  const me = ACTIONS.find((a) => a.id === id)!;
  const other = ACTIONS.find((a) => a.id !== id && keyFor(a, keys) === k);
  const next: Keys = { ...keys, [id]: k };
  if (other) next[other.id] = keyFor(me, keys);
  for (const a of ACTIONS) if (next[a.id] === a.key) delete next[a.id];
  return next;
}
export function bindButton(id: Action, button: number, pad: Buttons): Buttons {
  const me = ACTIONS.find((a) => a.id === id)!;
  const other = ACTIONS.find((a) => a.id !== id && buttonFor(a, pad) === button);
  const next: Buttons = { ...pad, [id]: button };
  const old = buttonFor(me, pad);
  if (other) {
    if (old === null) delete next[other.id];
    else next[other.id] = old;
  }
  for (const a of ACTIONS) if (next[a.id] === a.pad) delete next[a.id];
  return next;
}

export const parseKeys = (v: unknown): Keys => {
  const out: Keys = {};
  for (const a of ACTIONS) {
    const k = (v as Keys | null)?.[a.id];
    if (typeof k === 'string' && k.length < 12 && mayBind(k) && !/[<>"&]/.test(k)) out[a.id] = k.toLowerCase();
  }
  return new Set(ACTIONS.map((a) => keyFor(a, out))).size === ACTIONS.length ? out : {};
};
export const parseButtons = (v: unknown): Buttons => {
  const out: Buttons = {};
  for (const a of ACTIONS) {
    const b = (v as Buttons | null)?.[a.id];
    if (typeof b === 'number' && mayPress(b)) out[a.id] = b;
  }
  const used = ACTIONS.map((a) => buttonFor(a, out)).filter((b) => b !== null);
  return new Set(used).size === used.length ? out : {};
};

/** What a key is called on the button that shows it. */
export const keyName = (k: string) => (k === ' ' ? 'Space' : k.length === 1 ? k.toUpperCase() : k[0].toUpperCase() + k.slice(1));
/** The same for a controller: on an Xbox-style one, and on a PlayStation one. */
const BUTTONS: Record<number, [string, string]> = {
  0: ['A', 'Cross'], 1: ['B', 'Circle'], 2: ['X', 'Square'], 3: ['Y', 'Triangle'], 4: ['LB', 'L1'], 5: ['RB', 'R1'], 6: ['LT', 'L2'], 7: ['RT', 'R2'],
  8: ['View', 'Create'], 9: ['Menu', 'Options'], 10: ['Left stick', 'L3'], 11: ['Right stick', 'R3'], 16: ['Home', 'PS'],
};
export const buttonName = (n: number | null): [string, string] => (n === null ? ['None', 'None'] : BUTTONS[n] ?? [`Button ${n + 1}`, `Button ${n + 1}`]);

/** What the interface shows just now, so that every hint on every button is right. */
const now: { keys: Keys; pad: Buttons } = { keys: {}, pad: {} };
export const useKeys = (keys: Keys, pad: Buttons) => void Object.assign(now, { keys, pad });
/** Names of what does the same as one of the usual keys: the key itself, and the buttons. */
export function hintFor(usual: string): { key: string; pad: [string, string] | null } {
  const k = usual === 'Space' ? ' ' : usual.toLowerCase();
  const a = ACTIONS.find((x) => x.key === k);
  if (a) {
    const b = buttonFor(a, now.pad);
    return { key: keyName(keyFor(a, now.keys)), pad: b === null ? null : buttonName(b) };
  }
  return { key: usual, pad: { Esc: buttonName(1), Enter: buttonName(0), Stick: ['Left stick', 'Left stick'] as [string, string] }[usual] ?? null };
}
