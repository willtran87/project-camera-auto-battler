import { appendFileSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { type AddressInfo, connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeServer, PACE } from '../server/server.mjs';
import { tidyAddress } from '../src/app/server';

const folder = mkdtempSync(join(tmpdir(), 'autofocus-'));
const data = mkdtempSync(join(tmpdir(), 'autofocus-scores-'));
writeFileSync(join(folder, 'index.html'), '<!doctype html><title>Autofocus</title>');
const pace = { ...PACE, shop: 260, more: 0, battle: 500, grace: 60, gone: 120 };
const server = makeServer({ files: folder, data, pace });
let base = '';
const lines: AbortController[] = [];

beforeAll(async () => {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  for (const l of lines) l.abort();
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
  rmSync(folder, { recursive: true });
  rmSync(data, { recursive: true });
});

async function post(path: string, body: unknown) {
  const r = await fetch(base + path, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
  return { status: r.status, ...(await r.json()) };
}
const get = async (path: string) => { const r = await fetch(base + path); return { status: r.status, body: await r.json().catch(() => null) }; };

/** Somebody at a table, who remembers everything they were told. */
class Friend {
  heard: { event: string; data: any }[] = [];
  private line = new AbortController();
  private constructor(readonly code: string, readonly token: string) { this.listen(); }

  static async sit(name: string, code?: string) {
    const r = await post(code ? `/api/rooms/${code}/join` : '/api/rooms', { name, mark: 'v1' });
    expect(r.status).toBe(200);
    const f = new Friend(r.code, r.token);
    await f.next('state');
    return f;
  }

  listen() {
    this.line = new AbortController();
    lines.push(this.line);
    void fetch(`${base}/api/rooms/${this.code}/events?token=${this.token}`, { signal: this.line.signal }).then(async (r) => {
      let text = '';
      const words = new TextDecoder();
      for await (const part of r.body!) {
        text += words.decode(part as Uint8Array, { stream: true });
        for (let at = text.indexOf('\n\n'); at >= 0; at = text.indexOf('\n\n')) {
          const m = /^event: (\w+)\ndata: (.*)$/s.exec(text.slice(0, at));
          if (m) this.heard.push({ event: m[1], data: JSON.parse(m[2]) });
          text = text.slice(at + 2);
        }
      }
    }).catch(() => { /* Hung up. */ });
  }
  hangUp() { this.line.abort(); }
  say(action: string, body: object = {}) { return post(`/api/rooms/${this.code}/${action}`, { token: this.token, ...body }); }
  last(event: string) { return this.heard.filter((h) => h.event === event).at(-1)?.data; }
  /** Wait to be told something. */
  async next(event: string, fits: (data: any) => boolean = () => true, ms = 1500) {
    for (const until = Date.now() + ms; Date.now() < until; await new Promise((r) => setTimeout(r, 5))) {
      const hit = this.heard.find((h) => h.event === event && fits(h.data));
      if (hit) return hit.data;
    }
    throw new Error(`Never heard ${event}. Heard: ${this.heard.map((h) => h.event).join(' ')}`);
  }
  round(n: number) { return this.next('round', (d) => d.round === n); }
}

async function table(names: string[]) {
  const first = await Friend.sit(names[0]);
  const rest: Friend[] = [];
  for (const n of names.slice(1)) rest.push(await Friend.sit(n, first.code));
  return [first, ...rest];
}

describe('tables', () => {
  it('fills a table, starts it and passes every team to everybody', async () => {
    const [a, b, c] = await table(['Ansel', 'Berenice', 'Ansel']);
    expect(a.code).toMatch(/^[A-Z]{5}$/);
    const lobby = await a.next('state', (s) => s.names.length === 3);
    expect(lobby.names).toEqual(['Ansel', 'Berenice', 'Ansel 2']);
    expect((await b.say('start')).status).toBe(403);
    expect((await a.say('start', { quick: true })).status).toBe(200);
    const { game } = await c.next('state', (s) => s.game);
    expect(game).toMatchObject({ me: 2, quick: true, names: ['Ansel', 'Berenice', 'Ansel 2'], rounds: 0 });
    // Nobody can join halfway.
    expect((await post(`/api/rooms/${a.code}/join`, { name: 'Late', mark: 'v1' })).status).toBe(409);

    for (const [i, f] of [a, b, c].entries()) await f.say('move', { round: 1, move: { from: i } });
    for (const f of [a, b, c]) expect((await f.round(1)).moves).toEqual([{ from: 0 }, { from: 1 }, { from: 2 }]);
    // One that crossed with the end of the round is no fault, but changes nothing any more. One for a round to come is.
    expect(await a.say('move', { round: 1, move: { from: 9 } })).toEqual({ status: 200, late: true });
    expect((await a.say('move', { round: 3, move: {} })).status).toBe(409);
    a.heard = [];
    a.hangUp();
    a.listen();
    expect((await a.round(1)).moves[0]).toEqual({ from: 0 });
  });

  it('starts the clock when everybody is there, and goes on without whoever is too slow', async () => {
    const [a, b] = await table(['A', 'B']);
    await a.say('start');
    await a.say('arrive', { round: 1, mark: 7 });
    expect((await a.next('clock')).left).toBeNull();
    await b.say('arrive', { round: 1, mark: 7 });
    const clock = await b.next('clock', (c) => c.left !== null);
    expect(clock.left).toBeGreaterThan(150);
    await a.say('move', { round: 1, move: { a: 1 } });
    expect((await b.next('clock', (c) => c.done[0])).done).toEqual([true, false]);
    expect((await b.round(1)).moves).toEqual([{ a: 1 }, null]);
    expect(a.last('differ')).toBeUndefined();
    // Somebody whose game has gone another way is noticed.
    await a.say('arrive', { round: 2, mark: 1 });
    await b.say('arrive', { round: 2, mark: 2 });
    expect(await b.next('differ')).toEqual({ round: 2, marks: [1, 2] });
  });

  it('tells somebody who comes back everything they missed, and does not wait for somebody who has gone', async () => {
    const [a, b] = await table(['A', 'B']);
    await a.say('start');
    for (const f of [a, b]) await f.say('move', { round: 1, move: { n: 1 } });
    await a.round(1);
    b.hangUp();
    await a.next('state', (s) => s.game && !s.game.here[1]);
    await a.say('move', { round: 2, move: { n: 2 } });
    expect((await a.round(2)).moves).toEqual([{ n: 2 }, null]);
    b.heard = [];
    b.listen();
    expect((await b.round(1)).moves).toEqual([{ n: 1 }, { n: 1 }]);
    expect((await b.round(2)).moves).toEqual([{ n: 2 }, null]);
  });

  it('lets those who are out watch at their own speed, and plays again at the same table', async () => {
    const [a, b, c] = await table(['A', 'B', 'C']);
    await a.say('start');
    await a.say('arrive', { round: 1, out: true });
    await b.say('move', { round: 1, move: { b: 1 } });
    await c.say('move', { round: 1, move: { c: 1 } });
    expect((await a.round(1)).moves).toEqual([null, { b: 1 }, { c: 1 }]);
    expect((await a.say('move', { round: 2, move: {} })).status).toBe(409);
    expect((await a.say('start')).status).toBe(409);
    await b.say('arrive', { round: 2, out: true });
    await c.say('arrive', { round: 2, out: true });
    await a.next('state', (s) => s.game?.finished);
    // Only rivals are left. Whoever still watches gets one round after the other.
    await a.say('arrive', { round: 3 });
    expect((await a.round(3)).moves).toEqual([null, null, null]);
    // Somebody leaves and somebody else sits down.
    await a.say('leave');
    const d = await Friend.sit('D', b.code);
    expect((await d.say('arrive', { round: 4 })).status).toBe(200);
    expect(await d.next('state')).toMatchObject({ me: 2, host: 0, names: ['B', 'C', 'D'], game: { me: -1, finished: true } });
    expect((await b.say('start')).status).toBe(200);
    expect(await d.next('state', (s) => s.game && !s.game.finished)).toMatchObject({ game: { me: 2, names: ['B', 'C', 'D'], rounds: 0 } });
  });

  it('refuses what makes no sense', async () => {
    const a = await Friend.sit('  <b>Anna</b> of the very long name  ');
    expect((await a.next('state')).names).toEqual(['bAnnab of the ve']);
    expect((await a.say('start')).problem).toMatch('at least two');
    expect((await post(`/api/rooms/${a.code}/join`, { name: 'B', mark: 'v2' })).problem).toMatch('different version');
    expect((await post('/api/rooms/ZZZZZ/join', { name: 'B', mark: 'v1' })).status).toBe(404);
    expect((await post(`/api/rooms/${a.code}/start`, { token: 'guess' })).status).toBe(403);
    expect((await post('/api/rooms', '[1')).status).toBe(400);
    expect((await post('/api/rooms', JSON.stringify({ name: 'x'.repeat(70_000) }))).status).toBe(413);
    for (let i = 2; i <= 8; i++) await post(`/api/rooms/${a.code}/join`, { name: `F${i}`, mark: 'v1' });
    expect((await post(`/api/rooms/${a.code}/join`, { name: 'Nine', mark: 'v1' })).problem).toMatch('full');
  });
});

describe('daily scores', () => {
  const date = new Date().toISOString().slice(0, 10);
  const id = (n: number) => `somebody-number-${n}`;
  it('keeps the best result of each, in order, and gives nobody\'s id away', async () => {
    const send = (n: number, place: number, round: number, hp = 0) => post('/api/daily', { date, id: id(n), name: `P${n}`, place, round, hp });
    await send(1, 3, 15);
    await send(2, 1, 20, 40);
    await send(3, 1, 18, 5);
    await send(4, 3, 17);
    const mine = await send(1, 5, 9);
    expect(mine.top.map((s: { name: string }) => s.name)).toEqual(['P3', 'P2', 'P4', 'P1']);
    expect(mine.mine).toMatchObject({ rank: 4, place: 3, round: 15 });
    const seen = await get(`/api/daily?date=${date}`);
    expect(seen.body.all).toBe(4);
    expect(JSON.stringify(seen.body)).not.toContain('somebody');
    expect(JSON.parse(readFileSync(join(data, 'scores.json'), 'utf8'))[date]).toHaveLength(4);
    // Kept through a restart.
    expect(makeServer({ data }).listenerCount('request')).toBe(1);
  });

  it('takes no results that can\'t be', async () => {
    const good = { date, id: id(9), name: 'X', place: 1, round: 10, hp: 50 };
    for (const bad of [{ place: 0 }, { place: 9 }, { round: 1.5 }, { hp: 400 }, { date: '2020-01-01' }, { date: '__proto__' }, { id: 'x' }]) {
      expect((await post('/api/daily', { ...good, ...bad })).status, JSON.stringify(bad)).toBe(400);
    }
    expect((await get('/api/daily?date=constructor')).body).toMatchObject({ all: 0, top: [], mine: null });
  });
});

describe('the address of a server', () => {
  it('is tidied up, or refused', () => {
    expect(tidyAddress(' games.example.org ')).toBe('https://games.example.org/');
    expect(tidyAddress('192.168.0.12:5311')).toBe('http://192.168.0.12:5311/');
    expect(tidyAddress('localhost:5311')).toBe('http://localhost:5311/');
    expect(tidyAddress('https://example.org/autofocus?x=1#y')).toBe('https://example.org/autofocus/');
    for (const no of ['', 'nowhere at all', 'javascript:alert(1)', 'https://me:secret@example.org', 'https://']) expect(tidyAddress(no), no).toBeNull();
  });
});

describe('files', () => {
  const raw = (path: string) => new Promise<number>((done) => request(base + '/', { path }, (r) => { r.resume(); done(r.statusCode!); }).end());
  it('hands out the game and nothing outside it', async () => {
    const r = await fetch(`${base}/`);
    expect(r.headers.get('content-type')).toMatch('text/html');
    expect(await r.text()).toMatch('Autofocus');
    for (const path of ['/../package.json', '/..%2f..%2fpackage.json', '/%2e%2e/%2e%2e/windows/win.ini', '/..%5c..%5cpackage.json', '/nothing.js']) expect(await raw(path), path).toBe(404);
    expect(await raw('/%zz')).toBe(400);
  });

  it('sends text packed to whoever can unpack it, and as it is to others', async () => {
    const get = (headers: Record<string, string>) => new Promise<[string | undefined, Buffer]>((done) => request(`${base}/`, { headers }, (r) => {
      const parts: Buffer[] = [];
      r.on('data', (d: Buffer) => parts.push(d)).on('end', () => done([r.headers['content-encoding'], Buffer.concat(parts)]));
    }).end());
    const [way, small] = await get({ 'accept-encoding': 'gzip, br' });
    expect(way).toBe('gzip');
    const [none, plain] = await get({});
    expect(none).toBeUndefined();
    expect(gunzipSync(small).equals(plain)).toBe(true);
    // A newer build is noticed.
    writeFileSync(join(folder, 'index.html'), '<!doctype html><title>Autofocus, newer</title>');
    utimesSync(join(folder, 'index.html'), new Date(), new Date(Date.now() + 5000));
    expect(gunzipSync((await get({ 'accept-encoding': 'gzip' }))[1]).toString()).toMatch('newer');
  });

  it('sends as much as it promised, even of a file that grows meanwhile', async () => {
    const size = 32 << 20; // More than fits on the way, so that the server is still reading when the file grows.
    const path = join(folder, 'big.bin');
    writeFileSync(path, Buffer.alloc(size));
    const got = await new Promise<Buffer>((done, fail) => {
      const parts: Buffer[] = [];
      const line = connect((server.address() as AddressInfo).port, '127.0.0.1', () => line.write('GET /big.bin HTTP/1.1\r\nHost: x\r\n\r\nGET /nothing.js HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n'));
      line.once('data', () => {
        line.pause();
        appendFileSync(path, 'and more');
        setTimeout(() => line.resume(), 50);
      });
      line.on('data', (d: Buffer) => parts.push(d)).on('end', () => done(Buffer.concat(parts))).on('error', fail);
    });
    const body = got.indexOf('\r\n\r\n') + 4;
    expect(got.subarray(0, body).toString()).toMatch(`Content-Length: ${size}`);
    expect(got.subarray(body + size, body + size + 12).toString()).toBe('HTTP/1.1 404');
  });
});

describe('floods', () => {
  it('are held back per person, also behind another web server', async () => {
    const behind = makeServer({ proxy: true, pace });
    await new Promise<void>((r) => behind.listen(0, '127.0.0.1', () => r()));
    const at = `http://127.0.0.1:${(behind.address() as AddressInfo).port}/api/rooms`;
    const open = async (from: string) => (await fetch(at, { method: 'POST', headers: { 'x-forwarded-for': from }, body: JSON.stringify({ name: 'A', mark: 'v' }) })).status;
    const all: number[] = [];
    for (let i = 0; i < 22; i++) all.push(await open(`6.6.6.${i}, 1.1.1.1`));
    expect(all.filter((s) => s === 200)).toHaveLength(20);
    expect(all.at(-1)).toBe(429);
    expect(await open('2.2.2.2')).toBe(200);
    behind.closeAllConnections();
    await new Promise((r) => behind.close(r));
  });
});
