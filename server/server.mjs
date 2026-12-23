/**
 * The game's own small server: it hands out the finished game, lets friends share a table, and keeps the daily scores.
 * Needs nothing but Node. Run it with `npm run serve`, after `npm run build`.
 *
 *   --port 5311     where to listen
 *   --host 0.0.0.0  let other computers in; without it only this one can connect
 *   --data folder   where the daily scores are kept (server/data)
 *   --no-files      only the tables and scores, when the game itself lives somewhere else
 *   --proxy         another web server stands in front of this one, and says who is asking (X-Forwarded-For)
 *
 * A table is only a letterbox and a clock. Players hand in their teams, and when everybody has, or the time is up,
 * everybody gets everybody's. What happens then is worked out by each game for itself (src/game/live.ts).
 */
import { randomBytes, randomInt } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8', '.bin': 'application/octet-stream', '.glb': 'model/gltf-binary',
};
/** Letters that can't be taken for one another when somebody reads a code out. */
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const SEATS = 8;

/** Times in milliseconds, so that the tests can hurry. */
export const PACE = {
  /** For the first round's shop, more for each one after, and at most. */
  shop: 45_000, more: 3_000, most: 90_000,
  /** The longest anybody waits for others to finish watching. */
  battle: 75_000,
  /** On top of the time a player sees, for what is still on its way. */
  grace: 2_500,
  /** Away for this long, and nobody waits for you. */
  gone: 12_000,
  /** A table nobody has touched. */
  idle: 2 * 3600_000,
};

const cleanName = (s) => String(s ?? '').replace(/[^\p{L}\p{N} '.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
const whole = (n, from, to) => Number.isInteger(n) && n >= from && n <= to;

class Refused extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Everyone at one table, from the lobby to the last battle. */
class Room {
  constructor(code, mark, pace, onEmpty) {
    Object.assign(this, { code, mark, pace, onEmpty, seats: [], game: null, touched: Date.now(), timer: null });
  }

  join(name) {
    if (this.game && !this.finished) throw new Refused(409, 'They have already started. Ask for the code of the next game.');
    if (this.seats.length >= SEATS) throw new Refused(409, 'That table is full.');
    let nice = cleanName(name) || 'A friend';
    for (let n = 2; this.seats.some((s) => s.name === nice); n++) nice = `${(cleanName(name) || 'A friend').slice(0, 13)} ${n}`;
    const seat = { name: nice, token: randomBytes(18).toString('base64url'), stream: null, left: Date.now(), quit: false };
    this.seats.push(seat);
    this.tellAll();
    return { code: this.code, token: seat.token };
  }

  seatOf(token) {
    const seat = this.seats.find((s) => s.token === token);
    if (!seat) throw new Refused(403, "You don't have a seat at this table.");
    this.touched = Date.now();
    return seat;
  }

  /** Which player somebody is in the game that is going on, or -1 for whoever joined after it. */
  playing(seat) {
    return this.game ? this.game.players.findIndex((p) => p.seat === seat) : -1;
  }

  get finished() {
    return this.game !== null && this.game.players.every((p) => p.out);
  }

  /** Whoever has been there longest looks after the table. */
  get host() {
    return this.seats.find((s) => s.stream) ?? this.seats[0];
  }

  start(seat, quick) {
    if (seat !== this.host) throw new Refused(403, 'Only whoever looks after the table can start.');
    if (this.game && !this.finished) throw new Refused(409, 'The game has already started.');
    // Those who are no longer there don't take up a seat in the next game.
    this.seats = this.seats.filter((s) => s.stream);
    if (this.seats.length < 2) throw new Refused(409, 'You need at least two people.');
    this.game = {
      id: randomBytes(6).toString('base64url'), seed: randomInt(1, 2 ** 31), quick: quick === true, rounds: [],
      players: this.seats.map((seat) => ({ name: seat.name, seat, out: false })), open: null,
    };
    this.openRound();
    this.tellAll();
  }

  openRound() {
    const { game, pace } = this;
    game.open = { round: game.rounds.length + 1, moves: game.players.map(() => null), marks: game.players.map(() => null), arrived: new Set(), since: Date.now(), ends: null };
    // Nobody is held up for ever by somebody who is still watching a battle.
    if (this.finished) clearTimeout(this.timer);
    else this.wait(game.rounds.length ? pace.battle : pace.grace * 4, () => this.startClock());
  }

  wait(ms, then) {
    clearTimeout(this.timer);
    this.timer = setTimeout(then, ms);
    this.timer.unref?.();
  }

  /** Who is still being waited for. */
  waiting(done) {
    return this.game.players.map((p, i) => i).filter((i) => !this.game.players[i].out && this.here(this.game.players[i].seat) && !done(i));
  }

  here(s) {
    return !s.quit && (s.stream !== null || Date.now() - s.left < this.pace.gone);
  }

  arrive(seat, { round, mark, out }) {
    const { game } = this;
    const i = this.playing(seat);
    if (i < 0) return;
    if (out === true && !game.players[i].out) {
      game.players[i].out = true;
      this.tellAll();
    }
    const { open } = game;
    // Whoever is out may have been the only one the others were waiting for.
    if (round !== open.round) return this.look();
    open.arrived.add(i);
    if (whole(mark, 0, 2 ** 32)) open.marks[i] = mark;
    const marks = open.marks.filter((m) => m !== null);
    // Everybody should have worked out the same game. If not, somebody will want to start over from the letters.
    if (new Set(marks).size > 1) this.each((s) => this.send(s, 'differ', { round, marks: open.marks }));
    this.look();
  }

  move(seat, { round, move }) {
    const open = this.game?.open;
    const i = this.playing(seat);
    if (!open || i < 0) throw new Refused(409, 'No game has started.');
    // It crossed with the end of the round on its way here. Nobody did anything wrong.
    if (round < open.round) return { late: true };
    if (round !== open.round) throw new Refused(409, 'That round has not begun.');
    if (this.game.players[i].out) throw new Refused(409, 'You are out.');
    open.moves[i] = move && typeof move === 'object' ? move : null;
    open.arrived.add(i);
    this.look();
    return {};
  }

  startClock() {
    const { game, pace } = this;
    const { open } = game;
    if (open.ends || this.finished) return;
    const time = Math.min(pace.most, pace.shop + pace.more * (open.round - 1));
    open.ends = Date.now() + time;
    this.wait(time + pace.grace, () => this.closeRound());
    this.tellClock();
  }

  /** See whether the clock can start, or the round can close. */
  look() {
    const { open } = this.game;
    if (!open.arrived.size) return;
    if (!this.waiting((i) => open.moves[i]).length) return this.closeRound();
    if (!open.ends && !this.waiting((i) => open.arrived.has(i)).length) return this.startClock();
    this.tellClock();
  }

  closeRound() {
    const { game } = this;
    const { round, moves } = game.open;
    game.rounds.push(moves);
    this.openRound();
    this.each((s) => this.send(s, 'round', { game: game.id, round, moves }));
    // With nobody left at all there is nothing to go on with.
    if (!this.seats.some((s) => s.stream)) clearTimeout(this.timer);
  }

  // ------------------------------------------------------------ telling everybody

  each(f) {
    for (const s of this.seats) if (s.stream) f(s);
  }

  send(seat, event, data) {
    seat.stream?.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }

  state(seat) {
    const { game } = this;
    return {
      code: this.code, me: this.seats.indexOf(seat), host: this.seats.indexOf(this.host), names: this.seats.map((s) => s.name), here: this.seats.map((s) => this.here(s)),
      game: game && { me: this.playing(seat), here: game.players.map((p) => this.here(p.seat)), id: game.id, seed: game.seed, quick: game.quick, names: game.players.map((p) => p.name), out: game.players.map((p) => p.out), rounds: game.rounds.length, finished: this.finished },
    };
  }

  tellAll() {
    this.each((s) => this.send(s, 'state', this.state(s)));
  }

  tellClock() {
    const { open } = this.game;
    this.each((s) => this.send(s, 'clock', { round: open.round, left: open.ends === null ? null : Math.max(0, open.ends - Date.now()), done: open.moves.map(Boolean) }));
  }

  /** Somebody is listening: tell them everything so far. */
  listen(seat, stream) {
    seat.stream?.end();
    seat.stream = stream;
    seat.quit = false;
    this.tellAll();
    const { game } = this;
    if (this.playing(seat) >= 0) {
      game.rounds.forEach((moves, r) => this.send(seat, 'round', { game: game.id, round: r + 1, moves }));
      this.tellClock();
    }
    stream.on('close', () => {
      if (seat.stream !== stream) return;
      seat.stream = null;
      seat.left = Date.now();
      this.tellAll();
      const later = setTimeout(() => this.settle(), this.pace.gone + 50);
      later.unref?.();
    });
  }

  leave(seat) {
    const { stream } = seat;
    seat.quit = true;
    seat.stream = null;
    stream?.end();
    if (!this.game || this.finished) this.seats.splice(this.seats.indexOf(seat), 1);
    this.settle();
  }

  /** After somebody has gone. */
  settle() {
    this.tellAll();
    if (!this.seats.some((s) => s.stream)) {
      if (this.seats.every((s) => s.quit)) this.onEmpty(this);
      return;
    }
    if (this.game && !this.finished) this.look();
  }

  close() {
    clearTimeout(this.timer);
    for (const s of this.seats) {
      const { stream } = s;
      s.stream = null;
      stream?.end();
    }
  }
}

/** The best result of the day for everybody who sent one in. */
class Scores {
  constructor(folder) {
    this.file = folder && join(folder, 'scores.json');
    // Without a prototype, so that no date asked for can turn out to be something else.
    this.days = Object.create(null);
    try {
      if (this.file && existsSync(this.file)) Object.assign(this.days, JSON.parse(readFileSync(this.file, 'utf8')));
    } catch (e) {
      console.error(`Can't read ${this.file}, starting with empty scores.`, e.message);
      // Never write over something that might still be mended.
      renameSync(this.file, `${this.file}.damaged-${Date.now()}`);
    }
  }

  /** Better first: a higher place, then sooner if you won and later if you didn't, then more health. */
  static order(a, b) {
    return a.place - b.place || (a.place === 1 ? a.round - b.round : b.round - a.round) || b.hp - a.hp || a.at - b.at;
  }

  add({ date, id, name, place, round, hp }) {
    const now = Date.now();
    const days = [-1, 0, 1].map((d) => new Date(now + d * 864e5).toISOString().slice(0, 10));
    if (!days.includes(date)) throw new Refused(400, 'That is not one of the last days.');
    if (typeof id !== 'string' || !/^[\w-]{16,40}$/.test(id) || !whole(place, 1, 8) || !whole(round, 1, 60) || !whole(hp, 0, 100)) throw new Refused(400, "That isn't a result.");
    const list = (this.days[date] ??= []);
    const score = { id, name: cleanName(name) || 'Somebody', place, round, hp, at: now };
    const at = list.findIndex((s) => s.id === id);
    if (at < 0) {
      if (list.length >= 5000) throw new Refused(507, 'Today is full.');
      list.push(score);
    } else if (Scores.order(score, list[at]) < 0) list[at] = score;
    else list[at].name = score.name;
    list.sort(Scores.order);
    for (const day of Object.keys(this.days).sort().slice(0, -14)) delete this.days[day];
    this.save();
    return this.top(date, id);
  }

  /** The best fifty, and where you came. Nobody gets to see anybody else's id. */
  top(date, id) {
    const list = this.days[date] ?? [];
    const plain = ({ name, place, round, hp }, i) => ({ rank: i + 1, name, place, round, hp });
    const mine = id ? list.findIndex((s) => s.id === id) : -1;
    return { date, all: list.length, top: list.slice(0, 50).map((s, i) => ({ ...plain(s, i), ...(i === mine ? { me: true } : {}) })), mine: mine < 0 ? null : plain(list[mine], mine) };
  }

  save() {
    if (!this.file) return;
    mkdirSync(resolve(this.file, '..'), { recursive: true });
    writeFileSync(`${this.file}.new`, JSON.stringify(this.days));
    renameSync(`${this.file}.new`, this.file);
  }
}

/** Not more than so many of something a minute from one address. */
class Limit {
  constructor(most) {
    this.most = most;
    this.seen = new Map();
  }

  take(who) {
    const now = Math.floor(Date.now() / 60_000);
    const [at, n] = this.seen.get(who) ?? [now, 0];
    if (this.seen.size > 10_000) this.seen.clear();
    this.seen.set(who, at === now ? [now, n + 1] : [now, 1]);
    if (at === now && n >= this.most) throw new Refused(429, 'That is a lot at once. Try again in a minute.');
  }
}

async function bodyOf(req) {
  let text = '';
  for await (const part of req) {
    text += part;
    if (text.length > 64_000) throw new Refused(413, 'That is too much.');
  }
  try {
    const body = JSON.parse(text || '{}');
    if (body && typeof body === 'object') return body;
  } catch { /* Refused below. */ }
  throw new Refused(400, "That can't be read.");
}

export function makeServer({ files = null, data = null, pace = PACE, rooms: most = 300, proxy = false } = {}) {
  const rooms = new Map();
  const scores = new Scores(data);
  const asks = new Limit(600);
  const opens = new Limit(20);
  const forget = (room) => {
    room.close();
    rooms.delete(room.code);
  };
  const tidy = setInterval(() => {
    for (const r of rooms.values()) {
      if (Date.now() - r.touched > pace.idle) forget(r);
      // Keeps the line open through anything in between that hangs up on silence.
      else r.each((s) => s.stream.write(': still here\n\n'));
    }
  }, 20_000);
  tidy.unref();

  const roomOf = (code) => {
    const room = rooms.get(String(code).toUpperCase());
    if (!room) throw new Refused(404, 'There is no table with that code.');
    return room;
  };

  async function api(req, res, url) {
    // Anyone can write anything in that line, but the last address in it is from the web server in front.
    const who = (proxy && String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim()) || (req.socket.remoteAddress ?? '');
    const [, , what, code, action] = url.pathname.split('/');
    const q = url.searchParams;
    const answer = (body) => {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(body));
    };
    asks.take(who);
    if (req.method === 'GET') {
      if (what === 'hello') return answer({ autofocus: 1 });
      if (what === 'daily') return answer(scores.top(q.get('date') ?? '', q.get('id')));
      if (what === 'rooms' && action === 'events') {
        const room = roomOf(code);
        const seat = room.seatOf(q.get('token'));
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
        res.write('retry: 1500\n\n');
        return room.listen(seat, res);
      }
      throw new Refused(404, 'There is nothing here.');
    }
    if (req.method !== 'POST') throw new Refused(405, "That isn't possible.");
    const body = await bodyOf(req);
    if (what === 'daily') return answer(scores.add(body));
    if (what !== 'rooms') throw new Refused(404, 'There is nothing here.');
    if (!code) {
      opens.take(who);
      if (rooms.size >= most) throw new Refused(503, 'Every table is taken. Try again later.');
      let fresh;
      do fresh = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (rooms.has(fresh));
      const room = new Room(fresh, body.mark, pace, forget);
      rooms.set(fresh, room);
      return answer(room.join(body.name));
    }
    const room = roomOf(code);
    if (action === 'join') {
      if (body.mark !== room.mark) throw new Refused(409, 'You have a different version of the game from the others. Reload it, all of you, and try again.');
      return answer(room.join(body.name));
    }
    const seat = room.seatOf(body.token);
    if (action === 'start') room.start(seat, body.quick);
    else if (action === 'arrive') room.arrive(seat, body);
    else if (action === 'move') return answer(room.move(seat, body));
    else if (action === 'leave') room.leave(seat);
    else throw new Refused(404, 'There is nothing here.');
    answer({});
  }

  /** Text files, squeezed once and kept. */
  const packed = new Map();
  function file(req, res, url) {
    if (!files || (req.method !== 'GET' && req.method !== 'HEAD')) throw new Refused(404, 'There is nothing here.');
    const root = resolve(files);
    let path = resolve(root, `.${decodeURIComponent(url.pathname)}`);
    if (path !== root && !path.startsWith(root + sep)) throw new Refused(404, 'There is nothing here.');
    if (existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html');
    if (!existsSync(path)) throw new Refused(404, 'There is nothing here.');
    // Built files have a mark of their contents in their name, and never change.
    const lasting = /[\\/]assets[\\/]/.test(path);
    const { size, mtimeMs } = statSync(path);
    const head = { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream', 'Cache-Control': lasting ? 'public, max-age=31536000, immutable' : 'no-cache', Vary: 'Accept-Encoding' };
    // Text is sent at a quarter of its size. Pictures and models are packed already.
    if (/\.(html|js|css|json|webmanifest|txt|svg)$/.test(path) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) {
      let small = packed.get(path);
      if (small?.at !== mtimeMs) packed.set(path, (small = { at: mtimeMs, data: gzipSync(readFileSync(path)) }));
      res.writeHead(200, { ...head, 'Content-Encoding': 'gzip', 'Content-Length': small.data.length });
      return res.end(req.method === 'HEAD' ? undefined : small.data);
    }
    res.writeHead(200, { ...head, 'Content-Length': size });
    if (req.method === 'HEAD' || !size) return res.end();
    // No more than was promised, even if the file grows meanwhile: the rest would be taken for the next answer.
    createReadStream(path, { end: size - 1 }).pipe(res);
  }

  const server = createServer((req, res) => {
    void (async () => {
      const url = new URL(req.url ?? '/', 'http://here');
      // The game itself may be served from somewhere else. There are no cookies, so there is nothing to give away.
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (req.method === 'OPTIONS') {
        res.writeHead(204, { 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Max-Age': '86400' });
        return res.end();
      }
      if (url.pathname.startsWith('/api/')) await api(req, res, url);
      else file(req, res, url);
    })().catch((e) => {
      const known = e instanceof Refused;
      if (!known) console.error(e);
      if (res.headersSent) return res.end();
      res.writeHead(known ? e.status : e instanceof URIError ? 400 : 500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ problem: known ? e.message : 'Something went wrong here.' }));
    });
  });
  server.on('close', () => {
    clearInterval(tidy);
    for (const r of rooms.values()) r.close();
  });
  return server;
}

const option = (name, or) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? or : process.argv[i + 1];
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = +option('port', process.env.PORT ?? 5311);
  const host = option('host', '127.0.0.1');
  const files = process.argv.includes('--no-files') ? null : resolve(HERE, '../dist');
  if (files && !existsSync(files)) {
    console.error('There is no finished game yet. Run "npm run build" first.');
    process.exit(1);
  }
  makeServer({ files, data: resolve(option('data', join(HERE, 'data'))), proxy: process.argv.includes('--proxy') }).listen(port, host, () => {
    console.log(`Autofocus is at http://localhost:${port}`);
    if (host === '127.0.0.1') console.log('Only this computer can connect. Add --host 0.0.0.0 to let others on your network in.');
    else for (const a of Object.values(networkInterfaces()).flat()) if (a.family === 'IPv4' && !a.internal) console.log(`For others on the same network: http://${a.address}:${port}`);
  });
}
