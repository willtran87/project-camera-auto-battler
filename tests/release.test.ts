import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { crc32, inflateRawSync } from 'node:zlib';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Notes } from '../src/app/notes';
import { parseSettings } from '../src/app/settings';
import { licences } from '../scripts/licences.mjs';
import { zip } from '../scripts/zip.mjs';

/** Unpack a zip the way other programs do: from the list at the end. */
function unzip(z: Buffer): Record<string, Buffer> {
  const end = z.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  const out: Record<string, Buffer> = {};
  let at = z.readUInt32LE(end + 16);
  for (let i = 0; i < z.readUInt16LE(end + 10); i++) {
    expect(z.toString('latin1', at, at + 4)).toBe('PK\x01\x02');
    const [way, sum, small, size, name, extra, note, head] = [z.readUInt16LE(at + 10), z.readUInt32LE(at + 16), z.readUInt32LE(at + 20), z.readUInt32LE(at + 24), z.readUInt16LE(at + 28), z.readUInt16LE(at + 30), z.readUInt16LE(at + 32), z.readUInt32LE(at + 42)];
    const path = z.toString('utf8', at + 46, at + 46 + name);
    const from = head + 30 + z.readUInt16LE(head + 26) + z.readUInt16LE(head + 28);
    const body = z.subarray(from, from + small);
    const data = way === 8 ? inflateRawSync(body) : body;
    expect([data.length, crc32(data)]).toEqual([size, sum]);
    out[path] = data;
    at += 46 + name + extra + note;
  }
  expect(at).toBe(end);
  return out;
}

describe('a release', () => {
  it('is packed so that it can be unpacked', () => {
    const files: [string, Buffer][] = [
      ['index.html', Buffer.from('<p>hello</p>'.repeat(400))], ['a\\folder\\é.bin', Buffer.from(Uint8Array.from({ length: 900 }, (_, i) => (i * 7919) % 251))], ['empty.txt', Buffer.alloc(0)],
    ];
    const z = zip(files);
    expect(z.length).toBeLessThan(2000);
    const got = unzip(z);
    expect(Object.keys(got)).toEqual(['index.html', 'a/folder/é.bin', 'empty.txt']);
    for (const [i, [, data]] of files.entries()) expect(Object.values(got)[i].equals(data)).toBe(true);
    expect(zip(files).equals(z)).toBe(true);
  });

  it('comes with the licence of everything others made', () => {
    const text = licences();
    for (const part of ['three.js authors', 'The Barlow Project Authors', 'DSEG', 'Kaushan Script', 'Mozilla Foundation', 'Krona']) expect(text).toContain(part);
    expect(text.match(/SIL OPEN FONT LICENSE/gi)!.length).toBeGreaterThanOrEqual(6);
  });
});

describe('the documentation', () => {
  const pages = ['README.md', 'PLAYTEST.md', 'RELEASE.md', 'ROADMAP.md'].map((f) => [f, readFileSync(f, 'utf8')] as const);
  const { scripts } = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> };

  it('names only commands and files that there are', () => {
    // Made by the build and by the server.
    const made = ['LICENCES.txt', 'server/data/scores.json'];
    const wrong = pages.flatMap(([page, text]) => [
      ...[...text.matchAll(/npm run (?:-s )?([\w:]+)/g)].map((m) => m[1]).filter((c) => !scripts[c]),
      ...[...text.matchAll(/`([\w./-]+\.(?:ts|mjs|js|py|sh|css|md|json|jpg|txt))`/g)].map((m) => m[1])
        .filter((f) => !made.includes(f) && !['', 'src/', 'src/app/', 'src/render/', 'src/ui/', 'blender/', 'scripts/'].some((d) => existsSync(d + f))),
    ].map((x) => `${page}: ${x}`));
    expect(wrong).toEqual([]);
  });

  it('leaves out no command, and no kind of model', () => {
    const [, readme] = pages[0];
    expect(Object.keys(scripts).filter((c) => c !== 'test' && !readme.includes(`\`npm run ${c}`))).toEqual([]);
    const kinds = readdirSync('blender').flatMap((f) => /^build_(\w+)\.py$/.exec(f)?.[1] ?? []);
    const list = readme.split('\n').find((l) => l.includes('Rebuilds one kind'))!;
    expect(kinds.filter((k) => !list.includes(`\`${k}\``))).toEqual([]);
  });
});

describe('notes from people who try the game', () => {
  beforeEach(() => {
    const kept: Record<string, string> = {};
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => void (kept[k] = v), removeItem: (k: string) => delete kept[k] });
  });
  const on = { browser: 'Some browser', screen: '800 by 600', card: 'Some card' };

  it('keep a diary that survives a reload, and what broke', () => {
    const n = new Notes();
    n.add('New run: auto', new Date(2026, 0, 2, 9, 5, 7));
    n.fault(new Error('Oh\nno'));
    for (let i = 0; i < 200; i++) n.frame(20);
    n.frame(5000);
    const text = n.file(on, parseSettings('{"name":"Ansel","mode":"auto"}'), '1.2.3');
    expect(text).toContain('Autofocus 1.2.3');
    expect(text).toContain('09:05:07  New run: auto');
    expect(text).toMatch(/FAULT Oh no/);
    expect(text).toContain('Pictures a second: 50');
    // The name somebody plays under is nobody's business.
    expect(text).not.toContain('Ansel');
    expect(new Notes().file(on, parseSettings(null), '1.2.3')).toContain('New run: auto');
  });

  it('do not grow without end', () => {
    const n = new Notes();
    for (let i = 0; i < 1000; i++) n.add(`line ${i}`);
    const lines = n.file(on, parseSettings(null), '1').split('\n').filter((l) => /line \d/.test(l));
    expect(lines).toHaveLength(400);
    expect(lines.at(-1)).toContain('line 999');
  });
});
