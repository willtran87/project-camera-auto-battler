/**
 * Other languages. The game is written in English, and what it says is translated on its way to the screen: every
 * piece of text that enters the page is looked up in src/words, by the English of it. In there `#` stands for a number
 * and `{}` for something filled in, such as a camera's name. `npm run words` lists what has no translation yet.
 */
export const LANGUAGES = [['en', 'English'], ['de', 'Deutsch'], ['es', 'Español'], ['fr', 'Français']] as const;
export type Language = (typeof LANGUAGES)[number][0];
type Words = Record<string, string>;

const FILES: Record<Exclude<Language, 'en'>, () => Promise<{ default: Words }>> = {
  de: () => import('../words/de.json'), es: () => import('../words/es.json'), fr: () => import('../words/fr.json'),
};
const LOCALES: Record<Language, string> = { en: 'en-GB', de: 'de-DE', es: 'es-ES', fr: 'fr-FR' };

/** The first of a visitor's languages that the game speaks. */
export function languageOf(wanted: readonly string[]): Language {
  for (const w of wanted) {
    const found = LANGUAGES.find(([id]) => w.toLowerCase().split('-')[0] === id);
    if (found) return found[0];
  }
  return 'en';
}

const NUMBER = /\d+(?:[.,]\d+)*/g;
const LETTERS = /\p{L}/u;

interface Pattern { is: RegExp; to: string; weight: number; kinds: string[] }

let language: Language = 'en';
let words: Words | null = null;
let patterns: Pattern[] = [];
/** The same words without capitals, for names that are used in the middle of a sentence. */
let folded: Words = {};
let known = new Map<string, string>();

/** A finger taps where a mouse clicks, so on a touch screen that is what is said. The game's own texts all say click. */
const FINGER: Record<Language, [RegExp, string]> = { en: [/\bClick\b/g, 'Tap'], de: [/\bKlick\b/g, 'Tipp'], es: [/\bHaz clic en\b/g, 'Toca'], fr: [/\bClique\b/g, 'Appuie'] };
let finger = false;
export const useFinger = (on: boolean) => {
  finger = on;
  known = new Map();
};
const handed = (s: string) => (finger ? s.replace(...FINGER[language]) : s);

/** What has been asked for and isn't there. Names of cameras and people end up here too, and stay as they are. */
export const missed = new Set<string>();

/** For dates. */
export const locale = () => LOCALES[language];

/** Use a language from now on. */
export function speak(as: Language, dictionary: Words | null) {
  language = as;
  words = dictionary;
  known = new Map();
  missed.clear();
  folded = Object.fromEntries(Object.entries(dictionary ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
  patterns = Object.entries(dictionary ?? {}).filter(([k]) => k.includes('{}')).map(([k, to]) => ({
    to,
    kinds: k.match(/\{\}|#/g)!,
    weight: k.replace(/\{\}|[^\p{L}]/gu, '').length,
    is: new RegExp(`^${k.split(/(\{\}|#)/).map((p) => (p === '{}' ? '(.*?)' : p === '#' ? '(\\d+(?:[.,]\\d+)*)' : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('')}$`, 's'),
  })).sort((a, b) => b.weight - a.weight);
}

/** Fetch a language and use it. If it can't be had, the game goes on in English. */
export async function learn(as: Language) {
  let dictionary: Words | null = null;
  if (as !== 'en') {
    try {
      dictionary = (await FILES[as]()).default;
    } catch (e) {
      console.warn(e);
      as = 'en';
    }
  }
  speak(as, dictionary);
  if (typeof document !== 'undefined') document.documentElement.lang = as;
}

/** 1.5 and 1,250 the way they are written elsewhere. */
function number(n: string): string {
  if (/^\d{1,3}(,\d{3})+$/.test(n)) return n.replaceAll(',', language === 'fr' ? '\u202f' : '.');
  return /^\d+\.\d+$/.test(n) ? n.replace('.', ',') : n;
}

/** Fill in a translation, in order, or by number where the order is different: `{2}` and `#{1}`. */
function fill(to: string, pieces: string[], numbers: string[]): string {
  let [p, n] = [0, 0];
  return to.replace(/#\{(\d)\}|\{(\d?)\}|#/g, (whole, nth, which) => {
    if (whole === '#') return number(numbers[n++] ?? '');
    if (nth) return number(numbers[+nth - 1] ?? '');
    return pieces[which ? +which - 1 : p++] ?? '';
  });
}

/** A word that is in the list with a capital, used without one. German keeps the capitals of its nouns. */
function inside(key: string): string | undefined {
  const as = folded[key.toLowerCase()];
  return as && language !== 'de' && key[0] !== key[0].toUpperCase() ? as[0].toLowerCase() + as.slice(1) : as;
}

/** Exactly what is in the list, give or take a full stop: some lines only get theirs when they are put after one another. */
function exact(s: string): string | null {
  const numbers: string[] = [];
  const key = s.replace(NUMBER, (n) => (numbers.push(n), '#'));
  const whole = words![key] ?? inside(key);
  if (whole !== undefined) return fill(whole, [], numbers);
  if (!key.endsWith('.')) {
    const more = words![`${key}.`];
    return more === undefined ? null : fill(more, [], numbers).replace(/\.$/, '');
  }
  const stop = words![key.slice(0, -1)];
  return stop === undefined ? null : `${fill(stop, [], numbers)}.`;
}

/** Sentences on lines of their own, except where a few of them are in the list together. */
function together(s: string): string {
  const all = s.split(SENTENCES);
  const out: string[] = [];
  for (let i = 0; i < all.length; ) {
    let n = all.length - i;
    while (n > 1 && exact(all.slice(i, i + n).join(' ')) === null) n--;
    out.push(all.slice(i, i + n).join(' '));
    i += n;
  }
  return out.join('\n');
}

/** A piece that is likely to be a name: short, and it starts with a capital or a number. */
const nameLike = (s: string) => s.length < 32 && /^[\p{Lu}\d]/u.test(s) && !/[.!?]$/.test(s);

/**
 * Look a piece of text up: as it is, then as a sentence with something filled in, then sentence by sentence, and at
 * last as a list. What can't be found on the way that is taken goes into `lost`.
 */
function find(s: string, deep: number, lost: string[]): string | null {
  if (!LETTERS.test(s)) return s.replace(NUMBER, number);
  const whole = exact(s);
  if (whole !== null || deep > 5) return whole;
  // A list of things that are all known. Otherwise "a red strap and a tan strap" is taken for one strap.
  if (!/[.!?:]$/.test(s)) {
    const none: string[] = [];
    const things = listed(s, deep, none);
    if (things && !none.length) return things;
  }
  const sure = patterns.filter((p) => p.weight >= SURE);
  // One sentence with something filled in.
  for (const p of sure) {
    const got = match(p, s, deep, lost, true);
    if (got) return got;
  }
  // Several sentences, if they can all be found.
  const loose: string[] = [];
  const sentences = inParts(together(s), '\n', deep, loose);
  if (sentences && loose.every(nameLike)) return lost.push(...loose), sentences.join(' ');
  // Something filled in that has sentences of its own.
  for (const p of sure) {
    const got = match(p, s, deep, lost);
    if (got) return got;
  }
  if (sentences) return lost.push(...loose), sentences.join(' ');
  const said = inParts(s, /(?<=^[^:]+): /, deep, lost);
  if (said) return said.join(language === 'fr' ? '\u00a0: ' : ': ');
  if (s.endsWith('.')) {
    const odd: string[] = [];
    const without = find(s.slice(0, -1), deep + 1, odd);
    if (without) return lost.push(...odd), `${without}.`;
  }
  for (const p of patterns) if (p.weight < SURE) {
    // There is little to go by here, so everything in between has to make sense as well.
    const odd: string[] = [];
    const got = match(p, s, deep, odd);
    if (got && odd.every(nameLike)) return lost.push(...odd), got;
  }
  return listed(s, deep, lost);
}

/** This, that and the other, or this or that. */
function listed(s: string, deep: number, lost: string[]): string | null {
  const list = inParts(s, /, and |, | and | or (?:an? )?/, deep, lost);
  if (!list) return null;
  const last = / (and|or) [^,]*$/.exec(s)?.[1];
  return last ? `${list.slice(0, -1).join(', ')} ${words![last] ?? last} ${list.at(-1)}` : list.join(', ');
}

/** Letters of its own that a pattern needs to be recognised by. */
const SURE = 5;
const SENTENCES = /(?<=[.!?]) (?=\S)/;

function match({ is, to, kinds }: Pattern, s: string, deep: number, lost: string[], one = false): string | null {
  // Something at the end may have been left empty, and the space before it is gone.
  const m = is.exec(s) ?? is.exec(`${s} `);
  if (!m || (one && m.slice(1).some((x) => SENTENCES.test(x)))) return null;
  const pieces: string[] = [];
  const counted: string[] = [];
  kinds.forEach((k, i) => (k === '#' ? counted.push(m[i + 1]) : pieces.push(piece(m[i + 1], deep + 1, lost))));
  return fill(to, pieces, counted).trimEnd();
}

/** Translate the parts of something, if at least one of them can be. */
function inParts(s: string, cut: RegExp | string, deep: number, lost: string[]): string[] | null {
  const parts = s.split(cut);
  if (parts.length < 2) return null;
  const loose: string[] = [];
  const done = parts.map((p) => {
    const to = find(p, deep + 1, loose);
    if (to === null) loose.push(p);
    return to;
  });
  if (done.every((d, i) => d === null || !LETTERS.test(parts[i]))) return null;
  lost.push(...loose);
  return done.map((d, i) => d ?? parts[i]);
}

/** Something that was filled in: a word, a name, or a sentence of its own, with the spaces around it. */
function piece(s: string, deep: number, lost: string[]): string {
  const [, before, core, after] = /^(\s*)(.*?)(\s*)$/s.exec(s)!;
  if (!core) return s;
  const bare = /^([\d.,]+)(s|%)?$/.exec(core);
  if (bare) return before + number(bare[1]) + (bare[2] === '%' && language !== 'es' ? '\u00a0%' : bare[2] ?? '') + after;
  const found = find(core, deep, lost);
  if (found === null) lost.push(core);
  return before + (found ?? core) + after;
}

/** Say something in the language of the player. */
export function tr(text: string): string {
  if (!words || !text) return handed(text);
  let out = known.get(text);
  if (out === undefined) {
    const [, before, core, after] = /^(\s*)(.*?)(\s*)$/s.exec(text)!;
    const lost: string[] = [];
    out = handed(before + piece(core.replace(/\s+/g, ' '), 0, lost) + after);
    for (const l of lost) missed.add(l);
    // What changes all the time, such as health in a battle, shouldn't fill the memory.
    if (known.size > 4000) known.clear();
    known.set(text, out);
  }
  return out;
}

const ATTRIBUTES = ['aria-label', 'aria-description', 'title', 'alt', 'placeholder'];
const LEAVE = 'script, style, textarea, code, [translate="no"]';

let catchUp = () => {};
/** Translate what was put on the page just now, for whoever wants to measure it: other languages take more room. */
export const translated = () => catchUp();

/** Translate a part of the page, and everything that is put in it later, before the player gets to see it. */
export function translate(root: HTMLElement) {
  if (!words && !finger) return;
  // What was put there from here, so that it isn't looked at again.
  const ours = new WeakMap<Node, string>();
  const text = (n: Text) => {
    if (ours.get(n) === n.data || !n.parentElement || n.parentElement.closest(LEAVE)) return;
    const to = tr(n.data);
    ours.set(n, to);
    if (to !== n.data) n.data = to;
  };
  const read = new WeakMap<Element, Record<string, string>>();
  const attribute = (e: Element, a: string) => {
    const was = e.getAttribute(a);
    if (!was) return;
    let mine = read.get(e);
    if (!mine) read.set(e, (mine = {}));
    if (mine[a] === was) return;
    mine[a] = tr(was);
    if (mine[a] !== was) e.setAttribute(a, mine[a]);
  };
  const all = (n: Node) => {
    if (n instanceof Text) return text(n);
    if (!(n instanceof Element) || n.closest(LEAVE)) return;
    const walk = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) text(walk.currentNode as Text);
    for (const a of ATTRIBUTES) {
      attribute(n, a);
      for (const e of n.querySelectorAll(`[${a}]`)) attribute(e, a);
    }
  };
  all(root);
  const changed = (list: MutationRecord[]) => {
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach(all);
      else if (m.type === 'characterData') text(m.target as Text);
      else attribute(m.target as Element, m.attributeName!);
    }
  };
  const watch = new MutationObserver(changed);
  catchUp = () => changed(watch.takeRecords());
  watch.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES });
}
