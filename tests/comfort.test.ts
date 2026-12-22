import { beforeEach, describe, expect, it, vi } from 'vitest';
import { savePrints } from '../src/app/photos';
import { parseSettings } from '../src/app/settings';
import { Steady } from '../src/app/steady';
import { makeCopy, readCopy, useCopy } from '../src/app/transfer';
import { UNITS } from '../src/data/units';
import { sifted, traitsOfUnit } from '../src/ui/catalogue';

/** The browser's storage, with room for so many letters. */
function storage(room = Infinity) {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    removeItem: (k: string) => void m.delete(k),
    setItem(k: string, v: string) {
      const used = [...m].reduce((s, [key, x]) => s + (key === k ? 0 : x.length), 0);
      if (used + v.length > room) throw new DOMException('Full', 'QuotaExceededError');
      m.set(k, v);
    },
  };
}

/** Run for some seconds at so many milliseconds a picture, and note what was decided. */
function run(s: Steady, seconds: number, gap: number | ((n: number) => number)) {
  const out: string[] = [];
  for (let t = 0, n = 0; t < seconds * 1000; n++) {
    const g = typeof gap === 'number' ? gap : gap(n);
    t += g;
    const v = s.frame(g);
    if (v) out.push(`${v} ${s.level}`);
  }
  return out;
}

describe('keeping the picture smooth', () => {
  it('leaves a computer alone that keeps up, or only stumbles', () => {
    expect(run(new Steady(), 300, 16.7)).toEqual([]);
    // Twenty bad pictures in a row, every five seconds or so.
    expect(run(new Steady(), 300, (n) => (n % 300 < 20 ? 60 : 16.7))).toEqual([]);
    // Ten bad seconds, now and then.
    const s = new Steady();
    for (let i = 0; i < 10; i++) expect([...run(s, 10, 50), ...run(s, 20, 16.7)]).toEqual([]);
    // Whole seconds lost to something else.
    expect(run(new Steady(), 300, (n) => (n % 50 ? 16.7 : 1500))).toEqual([]);
  });

  it('gives something up after most of half a minute, and stops as soon as that helps', () => {
    const s = new Steady();
    expect(run(s, 22, 40)).toEqual([]);
    expect(run(s, 4, 40)).toEqual(['change 1']);
    expect(run(s, 200, 18)).toEqual(['helped 1']);
    // Later on it may need more.
    expect(run(s, 26, 40)).toEqual(['change 2']);
    expect(run(s, 60, 30)).toEqual(['helped 2']);
    expect([s.level, s.done]).toEqual([2, true]);
  });

  it('gives everything back if nothing helps, and does not try again', () => {
    const s = new Steady();
    // A screen that shows thirty pictures a second.
    expect(run(s, 600, 33.3)).toEqual(['change 1', 'change 2', 'change 0']);
    expect(s.done).toBe(true);
    const later = new Steady(1);
    expect(run(later, 600, 33.3)).toEqual(['change 2', 'change 1']);
  });

  it('is remembered for a week', () => {
    const of = (days: number) => parseSettings(JSON.stringify({ eased: { level: 1, at: Date.now() - days * 864e5, done: true } })).eased;
    expect(of(2)).toMatchObject({ level: 1, done: true });
    expect(of(8)).toMatchObject({ level: 0, done: false });
    expect(parseSettings('{"eased":7,"quality":"huge"}')).toEqual(parseSettings(null));
    expect(parseSettings('{"eased":{"level":9,"at":"now"}}')).toEqual(parseSettings(null));
  });
});

describe('a copy of your progress', () => {
  const run = '{"version":3,"round":7}';
  const print = { id: 1, at: 5, caption: "Round 2, beat O'Neil", src: 'data:image/jpeg;base64,AAAA' };
  beforeEach(() => {
    vi.stubGlobal('localStorage', storage());
    return () => vi.unstubAllGlobals();
  });

  it('brings everything back, and nothing that was here before', () => {
    localStorage.setItem('autofocus.run', run);
    localStorage.setItem('autofocus.prints', JSON.stringify([print]));
    localStorage.setItem('something.else', 'private');
    const text = makeCopy(1234);
    expect(text).not.toContain('private');
    localStorage.setItem('autofocus.run', '{"version":3,"round":1}');
    localStorage.setItem('autofocus.profile', '{"runs":9}');
    const copy = readCopy(text)!;
    expect(copy.at).toBe(1234);
    expect(useCopy(copy)).toBe(true);
    expect(localStorage.getItem('autofocus.run')).toBe(run);
    expect(JSON.parse(localStorage.getItem('autofocus.prints')!)).toEqual([print]);
    expect(localStorage.getItem('autofocus.profile')).toBe(null);
    expect(localStorage.getItem('something.else')).toBe('private');
  });

  it('refuses anything else', () => {
    const made = (data: unknown, more = {}) => JSON.stringify({ game: 'autofocus', version: 1, at: 5, data, ...more });
    expect(readCopy(made({ 'autofocus.run': run }))).not.toBe(null);
    for (const bad of ['', 'null', '[]', '{}', '{"game":"chess"}', made({}), made(null), made({ 'autofocus.run': 'not json' }), made({ 'autofocus.run': 7 }), made({ other: run }),
      made({ 'autofocus.run': run }, { version: 2 }), made({ 'autofocus.run': run }, { at: 'x' }), made({ 'autofocus.profile': '{"<b>":1}' })]) expect(readCopy(bad), bad).toBe(null);
  });

  it('takes out what could end up as part of the page', () => {
    const { data } = readCopy(JSON.stringify({ game: 'autofocus', version: 1, at: 5, data: { 'autofocus.run': '{"players":[{"name":"<img src=x onerror=alert(1)>","quip":"\\""}]}' } }))!;
    expect(data['autofocus.run']).not.toMatch(/[<>]|\\"/);
  });

  it('leaves everything as it was when there is no room', () => {
    vi.stubGlobal('localStorage', storage(200));
    localStorage.setItem('autofocus.run', run);
    expect(useCopy({ at: 1, data: { 'autofocus.profile': '{}', 'autofocus.prints': JSON.stringify('x'.repeat(300)) } })).toBe(false);
    expect(localStorage.getItem('autofocus.run')).toBe(run);
    expect(localStorage.getItem('autofocus.profile')).toBe(null);
  });

  it('lets the oldest prints go when the album no longer fits', () => {
    vi.stubGlobal('localStorage', storage(500));
    const many = Array.from({ length: 20 }, (_, i) => ({ ...print, id: i }));
    const kept = savePrints(many);
    expect(kept.length).toBeGreaterThan(2);
    expect(kept.length).toBeLessThan(20);
    expect(kept[0].id).toBe(0);
  });
});

describe('the shelf of cameras', () => {
  it('shows every camera, cheapest first, until told otherwise', () => {
    const all = sifted({ cost: 0, trait: '', sort: 'cost' });
    expect(all.length).toBe(UNITS.length);
    expect(all.map((u) => u.cost)).toEqual([...all.map((u) => u.cost)].sort());
  });

  it('filters by price and trait together, and sorts by what is asked', () => {
    for (const u of UNITS.slice(0, 12)) for (const trait of traitsOfUnit(u)) {
      const list = sifted({ cost: u.cost, trait, sort: 'name' });
      expect(list).toContain(u);
      expect(list.every((x) => x.cost === u.cost && traitsOfUnit(x).includes(trait))).toBe(true);
      expect(list.map((x) => x.name)).toEqual(list.map((x) => x.name).sort((a, b) => a.localeCompare(b, 'en')));
    }
    const strong = sifted({ cost: 0, trait: '', sort: 'hp' }).map((u) => u.hp);
    expect(strong).toEqual([...strong].sort((a, b) => b - a));
  });
});
