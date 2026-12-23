import { afterEach, describe, expect, it } from 'vitest';
import de from '../src/words/de.json';
import es from '../src/words/es.json';
import fr from '../src/words/fr.json';
import { needed, places } from '../scripts/words.mjs';
import { languageOf, missed, speak, tr, useFinger } from '../src/ui/words';

const ALL = { de, es, fr } as Record<'de' | 'es' | 'fr', Record<string, string>>;
const want = needed();
afterEach(() => { speak('en', null); useFinger(false); missed.clear(); });

describe.each(Object.entries(ALL))('the words in %s', (id, words) => {
  it('are all there, and none are left over', () => {
    expect([...want.keys()].filter((k) => !words[k]).map((k) => `${want.get(k)}: ${k}`)).toEqual([]);
    expect(Object.keys(words).filter((k) => !want.has(k))).toEqual([]);
  });

  it('fill in the same things as the English', () => {
    expect(Object.entries(words).filter(([k, v]) => places(k) !== places(v))).toEqual([]);
  });

  it('are clean: no marks of the page, no straight quotes, nothing cut off', () => {
    expect(Object.entries(words).filter(([k, v]) => v !== v.trim() || (/[<>"]/.test(v) && !/[<>"]/.test(k)) || /‹|›\s*$|\uFFFD/.test(v))).toEqual([]);
  });

  it('are really translated', () => {
    const same = Object.entries(words).filter(([k, v]) => k === v && /\p{L}{4}/u.test(k));
    // Some words are the same in both, such as Album.
    expect(same.length, same.map(([k]) => k).join(', ')).toBeLessThan(want.size * 0.06);
  });

  it('say tap instead of click to a finger, wherever a click is asked for', () => {
    const [click, tap] = { de: [/klick/i, /\bTipp\b/], es: [/\bclic\b/i, /\bToca\b/], fr: [/\bclique/i, /\bAppuie\b/] }[id as 'de'];
    speak(id as 'de', words);
    const asked = Object.keys(words).filter((k) => /\bclick\b/i.test(k));
    expect(asked.length).toBeGreaterThan(5);
    for (const k of asked) expect(tr(k)).toMatch(click);
    useFinger(true);
    for (const k of asked) {
      expect(tr(k)).toMatch(tap);
      expect(tr(k)).not.toMatch(click);
    }
  });

  it('put sentences together from what is filled in', () => {
    speak(id as 'de', words);
    for (const s of [
      'After 9 seconds, your Nikkon Eff3 went down to their Leeka Em3. From then on Bokeh Brenda was ahead for good.',
      'You lost to Bokeh Brenda. You lose 12 health. You have 34 health left.',
      'Buy Cannon AE-Won for 4 gold.', 'Tan leather strap', 'Made from tripod and lens cloth.', '20/60 exposure', '3rd',
      'Row 3, column 2. Nikkon Eff3, 2 stars.', 'Round 5. You have 12 gold and 80 health. Next you meet Bokeh Brenda.', 'Beat Bokeh Brenda.', '40/60 and 20 shield',
      'You can now use the champagne finish and red rope strap.', 'ring flash or a lucky strap', 'Left team, 5 cameras', 'Nikkon Eff3, 3,120 damage, 7 knockouts',
      '2 cameras too many on the table. Move them to your case, or sell.', '12 of 20 battles won, one knockout', '75 health, 3rd of 8.',
    ]) {
      const said = tr(s);
      expect(said, s).not.toBe(s);
      expect(said, s).not.toMatch(/[{}#]|undefined/);
      for (const name of ['Nikkon Eff3', 'Leeka Em3', 'Bokeh Brenda', 'Cannon AE-Won']) if (s.includes(name)) expect(said, s).toContain(name);
    }
    expect([...missed].filter((m) => !/Nikkon|Leeka|Brenda|Cannon/.test(m))).toEqual([]);
  });
});

describe('the English', () => {
  it('has no sentences made of halves, which nobody could translate', () => {
    // Two fill-ins side by side can't be told apart again, and a piece that starts with a comma belongs to something. The rest of
    // these follow a name in bold type on the credits, or a command.
    const halves = [...want.keys()].filter((k) => /\}\{|^[,.;] /.test(k) && !['src/ui/credits.ts', 'src/ui/live.ts'].includes(want.get(k)!));
    expect(halves).toEqual([]);
  });
});

describe('languages', () => {
  it('go by what the browser prefers, and otherwise English', () => {
    expect(languageOf(['de-AT', 'en'])).toBe('de');
    expect(languageOf(['pt-BR', 'es-MX'])).toBe('es');
    expect(languageOf(['nl', 'en-GB', 'fr'])).toBe('en');
    expect(languageOf([])).toBe('en');
  });

  it('leave everything alone in English', () => {
    speak('en', null);
    expect(tr('Buy Cannon AE-Won for 4 gold.')).toBe('Buy Cannon AE-Won for 4 gold.');
    expect(tr('Click one to buy that camera.')).toBe('Click one to buy that camera.');
    useFinger(true);
    expect(tr('Click one to buy that camera.')).toBe('Tap one to buy that camera.');
  });

  it('write numbers their own way', () => {
    speak('de', { 'A single hit for # damage.': 'Ein Treffer mit # Schaden.' });
    expect(tr('A single hit for 3,000 damage.')).toBe('Ein Treffer mit 3.000 Schaden.');
    expect(tr('0.65')).toBe('0,65');
    speak('fr', {});
    expect(tr('1,250')).toBe('1\u202f250');
  });

  it('can change the order of what is filled in', () => {
    speak('de', { '{} lost # health to {}.': '{2} nahm {1} #{1} Leben.' });
    expect(tr('Ann lost 12 health to Bob.')).toBe('Bob nahm Ann 12 Leben.');
  });
});
