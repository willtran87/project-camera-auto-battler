/**
 * Finds every piece of English in the source that a player can see, in the form the translations are keyed by:
 * one piece per run of text between tags, `{}` where something is filled in, `#` for a number.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** Read strings and templates out of TypeScript. A template's own strings, inside ${}, are found as well. */
export function strings(code) {
  const out = [];
  let i = 0;
  let last = '';
  const until = (closing) => {
    while (i < code.length) {
      const c = code[i];
      if (c === closing) return void i++;
      if (c === '/' && code[i + 1] === '/') { while (i < code.length && code[i] !== '\n') i++; continue; }
      if (c === '/' && code[i + 1] === '*') { i = code.indexOf('*/', i) + 2; continue; }
      if (c === '"' || c === "'") { out.push({ text: quoted(c), before: last }); last = 'x'; continue; }
      if (c === '`') { const before = last; const at = out.length; out.splice(at, 0, { text: template(), before }); last = 'x'; continue; }
      if (c === '/' && /[=(,:;!&|?{}\[+>]|^$/.test(last.at(-1) ?? '')) { regex(); last = 'x'; continue; }
      i++;
      if (c === '{') { until('}'); last = '}'; continue; }
      if (!/\s/.test(c)) last = (last + c).slice(-40);
    }
  };
  const quoted = (q) => {
    let s = '';
    for (i++; code[i] !== q; i++) s += code[i] === '\\' ? escape(code[++i]) : code[i];
    i++;
    return s;
  };
  const escape = (c) => ({ n: '\n', t: '\t' })[c] ?? c;
  const template = () => {
    let s = '';
    for (i++; code[i] !== '`'; ) {
      if (code[i] === '\\') { s += escape(code[i + 1]); i += 2; } else if (code[i] === '$' && code[i + 1] === '{') {
        i += 2;
        const was = last;
        last = '';
        until('}');
        last = was;
        s += '{}';
      } else s += code[i++];
    }
    i++;
    return s;
  };
  const regex = () => {
    let set = false;
    for (i++; set || code[i] !== '/'; i++) {
      if (code[i] === '\\') i++;
      else if (code[i] === '[') set = true;
      else if (code[i] === ']') set = false;
      if (code[i] === '\n') return;
    }
    i++;
  };
  until('');
  return out;
}

/** The runs of text in a bit of markup, and whatever is read out from its attributes. */
export function runs(html) {
  const out = [];
  const text = html.replace(/<(?:[a-z/!][^<>]*)>/gi, (tag) => {
    for (const [, , v] of tag.matchAll(/\b(aria-label|aria-description|title|alt|placeholder)="([^"]*)"/g)) out.push(v);
    return '\u0000';
  });
  // The beginning or end of a tag that goes on in another string.
  out.push(...text.replace(/^[^<>]*"\s*>|<[a-z][^>]*$/gi, '\u0000').split('\u0000'));
  return out.map((s) => s.replace(/&amp;/g, '&').replace(/&nbsp;/g, '\u00a0').replace(/\s+/g, ' ').trim()).filter((s) => /\p{L}{2}/u.test(s.replaceAll('{}', '')));
}

export const keyOf = (s) => s.replace(/\d+(?:[.,]\d+)*/g, '#');

const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : /\.ts$/.test(f.name) && !/\.d\.ts$/.test(f.name) ? [join(dir, f.name)] : []));

export function all(dir = 'src') {
  const found = new Map();
  for (const f of files(dir)) for (const { text, before } of strings(readFileSync(f, 'utf8'))) for (const r of runs(text)) {
    const k = keyOf(r);
    if (!found.has(k)) found.set(k, { file: f.replaceAll('\\', '/'), before });
  }
  return found;
}

/** What a player never sees: words for the program, names of files, and what is only for whoever makes the game. */
const HIDDEN = /src[\\/](app[\\/](notes|buzz|company|photos|profile|stand|winners|store|tabs|offline|opening)|render[\\/](?!battleView)|sim|game[\\/](?!state)|main|ambience|audio|music|overture|scores|voices)/;
const isCode = (k, before) => /^[a-z][\w-]*$/.test(k) || /^#?[#a-f]{2,9}$|^(sepia|saturate|grayscale|hue-rotate|rgb|textarea|script,|left:|autofocus )|^data-pad|#(px|rem)|\}px/.test(k) || /^[a-z]+#$|^(--|-ext|-#|\(|\{\}(rem|px|api)|&|== )|^autofocus\.|^(page|choice|menu|name|battle|shot|flash|left:|job|perk|rival)[ _:]?[a-z{]*[-a-z{}]*$|=>|px;|var\(|https?:|\{\}\w*\/|\w\/\{|\?\w+=|\[data|_debug_|sans-serif|alt="" |^(\.\w|\.\.\/|image\/|text\/|application\/|autofocus-|cost-|cubic-|translate|x#|eoz#|aria-|A[FB]#\.|utf-#|:hover|class="|src="|twist_|UTC|POST|AbortError|ABCDE|daily\?)/.test(k)
  || /import$|from$|querySelector(All)?(<\w+>)?\($|closest(<\w+>)?\($|classList\.\w+\($|className=$|Error\($|^xg,$/.test(before);
/** Single words that do reach the player. */
const SHORT = ['star', 'stars', 'left', 'right', 'piece', 'pieces', 'second', 'seconds', 'round', 'your', 'their', 'was', 'were', 'and', 'camera', 'cameras', 'key', 'win', 'wins', 'loss', 'losses', 'you', 'is', 'are', 'or', 'of', 'won', 'lost'];
/** Made on the spot, such as 3rd. */
const MADE = ['#st', '#nd', '#rd', '#th', '{} and {}', '{} or a {}', '# second', '# seconds', '# star', '# stars', '# camera', '{}/{} exposure', '{}/{} and {} shield', '{} strap', '{} finish', '{} pin', '{} paper', '{} with {}', 'sells the camera under the pointer, and', 'takes the last sale back.', 'The number keys buy slides, and', 'deals new ones.', 'their {}', 'your {}'];

/** The names of cameras, brands and rivals are names everywhere. */
function names() {
  const read = (f, re) => [...readFileSync(`src/data/${f}.ts`, 'utf8').matchAll(re)].map((m) => m[1]);
  return new Set([...read('units', /id: '\w+', name: '([^']+)', brand: '/g), ...read('traits', /name: '([^']+)', kind: 'brand'/g), ...read('rivals', /name: '([^']+)'/g), 'Blender', 'Three.js', 'DSEG', 'Barlow Semi Condensed', 'Barlow Condensed', 'Kaushan Script', 'Zilla Slab', 'Krona One', 'Autofocus', 'LB', 'RB', 'LT', 'RT', 'PS', 'npm run serve -- --host #'].map(keyOf));
}

/** Everything that needs a translation, with the file it comes from. */
export function needed() {
  const out = new Map();
  const skip = names();
  for (const [k, { file, before }] of all()) if (!HIDDEN.test(file) && !skip.has(k) && !isCode(k, before)) out.set(k, file);
  for (const k of [...SHORT, ...MADE]) out.set(k, 'filled in');
  return out;
}

/** Whatever has to be the same in a translation: what is filled in, and how often. */
export const places = (s) => (s.match(/#\{\d\}|\{\w*\}|#/g) ?? []).map((p) => (p.startsWith('#') ? '#' : p.replace(/\d/, ''))).sort().join(' ');

if (process.argv[1]?.replaceAll('\\', '/').endsWith('scripts/words.mjs')) {
  const want = needed();
  if (process.argv[2] === 'list') for (const [k, f] of want) console.log(`${f}\t${k}`);
  else for (const id of ['de', 'es', 'fr']) {
    const have = JSON.parse(readFileSync(`src/words/${id}.json`, 'utf8'));
    const missing = [...want.keys()].filter((k) => !have[k]);
    const wrong = Object.entries(have).filter(([k, v]) => places(k) !== places(v)).map(([k]) => k);
    const spare = Object.keys(have).filter((k) => !want.has(k));
    console.log(`${id}: ${missing.length} missing, ${wrong.length} with something left out or added, ${spare.length} no longer used`);
    for (const [what, list] of Object.entries({ missing, wrong, spare })) for (const k of list.slice(0, 40)) console.log(`  ${what}: ${k}`);
  }
}
