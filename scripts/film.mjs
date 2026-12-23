// The opening film as a video: npm run film, for exports/autofocus-opening.mp4. Needs Chrome and ffmpeg.
//   npm run film -- 3840 2160    in another size
//   npm run film -- 1920 1080 30 with fewer pictures a second
// Nothing is recorded while it plays. Every picture is worked out by itself, however long that takes, and so is the sound,
// so the video never stutters. Several shots are worked on at once.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [width = 1920, height = 1080, fps = 60] = process.argv.slice(2).map(Number);
const WORKERS = Number(process.env.FILM_WORKERS ?? 5);
/** Seconds of black after the last picture, for the sound to die away in. */
const TAIL = 2.2;
const RATE = 48000;
const out = join(root, 'exports', 'autofocus-opening.mp4');
const work = mkdtempSync(join(tmpdir(), 'autofocus-film-'));

/** Runs ffmpeg. What it says goes to the result, and it is an error if it fails. */
function ffmpeg(args) {
  const p = spawn('ffmpeg', ['-hide_banner', '-y', ...args], { stdio: ['pipe', 'ignore', 'pipe'] });
  let said = '';
  p.stderr.on('data', (d) => (said = (said + d).slice(-20000)));
  const done = new Promise((resolve, reject) => {
    p.on('error', () => reject(new Error('Could not start ffmpeg. Is it installed?')));
    p.on('close', (code) => (code === 0 ? resolve(said) : reject(new Error(said.slice(-1500)))));
  });
  // Whoever feeds it hears of a failure from `done`.
  p.stdin.on('error', () => {});
  return { feed: (b) => new Promise((r) => (p.stdin.write(b) ? r() : p.stdin.once('drain', r))), end: () => (p.stdin.end(), done), done };
}

const server = await createServer({ root, logLevel: 'error', server: { port: 0, hmr: false, watch: null } });
await server.listen();
const url = `http://localhost:${server.httpServer.address().port}/`;
const browsers = [];

/** The game, waiting to begin the film. */
async function visit() {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] });
  browsers.push(b);
  const page = await (await b.newContext({ viewport: { width, height } })).newPage();
  page.on('pageerror', (e) => console.error(e.message));
  await page.addInitScript(() => { localStorage['autofocus.prefs'] = JSON.stringify({ coached: true, film: true, muted: true, quality: 'best' }); });
  return page;
}

/** All of the sound, worked out faster than it can be heard. */
async function sound() {
  const page = await visit();
  await page.addInitScript(({ tail, rate }) => {
    Object.defineProperty(navigator, 'userActivation', { value: { hasBeenActive: true, isActive: true } });
    // The game asks for something to play sound with, and gets something that writes it down.
    window.AudioContext = class {
      constructor() {
        const c = new OfflineAudioContext(2, Math.ceil((window.__long + tail) * rate), rate);
        window.__paper = { c, go: c.resume.bind(c) };
        Object.defineProperties(c, { state: { get: () => 'running' }, resume: { value: async () => {} } });
        return c;
      }
    };
  }, { tail: TAIL, rate: RATE });
  await page.goto(url);
  await page.waitForSelector('.waiting .film-gate button', { timeout: 60_000 });
  const size = await page.evaluate(async () => {
    const [{ sound }, { Overture }, { LENGTH }] = await Promise.all([import('/src/audio.ts'), import('/src/overture.ts'), import('/src/data/opening.ts')]);
    window.__long = LENGTH;
    sound.muted = false;
    const film = new Overture();
    film.tune();
    const { c, go } = window.__paper;
    // It is told how far the film has got, as when it plays.
    film.follow(0);
    for (let t = 0.05; t < LENGTH; t += 0.05) void c.suspend(t).then(() => { film.follow(c.currentTime); void go(); });
    const b = await c.startRendering();
    const [l, r] = [b.getChannelData(0), b.getChannelData(1)];
    const both = new Float32Array(l.length * 2);
    for (let i = 0; i < l.length; i++) both[i * 2] = l[i], both[i * 2 + 1] = r[i];
    window.__heard = new Uint8Array(both.buffer);
    return window.__heard.length;
  });
  const parts = [];
  for (let at = 0; at < size; at += 6e6) {
    parts.push(Buffer.from(await page.evaluate(async (from) => {
      const text = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(new Blob([window.__heard.subarray(from, from + 6e6)])); });
      return text.slice(text.indexOf(',') + 1);
    }, at), 'base64'));
  }
  await page.context().browser().close();
  const raw = join(work, 'sound.f32');
  writeFileSync(raw, Buffer.concat(parts));
  const as = ['-f', 'f32le', '-ar', `${RATE}`, '-ac', '2', '-i', raw];
  // As loud as videos usually are, without touching what is quiet and what is loud within it.
  const said = await ffmpeg([...as, '-af', 'ebur128=peak=true', '-f', 'null', '-']).done;
  const [loud, peak] = [/I:\s+(-?[\d.]+) LUFS\s+Threshold/, /Peak:\s+(-?[\d.]+) dBFS/].map((x) => Number(x.exec(said.slice(said.lastIndexOf('Summary')))?.[1]));
  if (!Number.isFinite(loud) || !Number.isFinite(peak)) throw new Error('There is nothing to be heard.');
  return { as, louder: Math.min(-16 - loud, -1 - peak), loud, peak };
}

/** Works through the shots that are left, one after the other. */
async function pictures(left, files) {
  const page = await visit();
  await page.goto(url);
  await page.waitForSelector('.waiting .film-gate button', { timeout: 60_000 });
  await page.addStyleTag({ content: '.film-skip { display: none !important; }' });
  await page.evaluate(async () => {
    const { opening: o, stage } = window.autofocus;
    await o.lit;
    stage.renderer.setAnimationLoop(null);
    // As fine as it can be: nobody is waiting for it.
    o.cost = 0;
    o.film.ease(1);
    await o.start();
  });
  const cdp = await page.context().newCDPSession(page);
  for (let shot = left.shift(); shot; shot = left.shift()) {
    const { i, from, count } = shot;
    files[i] = join(work, `${String(i).padStart(2, '0')}.mkv`);
    const film = ffmpeg(['-f', 'image2pipe', '-framerate', `${fps}`, '-c:v', 'png', '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-threads', '4', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', files[i]]);
    for (let n = 0; n < count; n++) {
      await page.evaluate(({ at, step }) => new Promise((done) => requestAnimationFrame(() => {
        const { autofocus: app } = window;
        if (at === null) app.frame(step);
        else {
          app.opening.film.crop(app.opening.layer.frame());
          app.opening.seek(at);
          app.stage.render(0);
        }
        requestAnimationFrame(() => done());
      })), { at: n ? null : from + 1e-4, step: 1 / fps });
      await film.feed(Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true })).data, 'base64'));
    }
    await film.end();
    console.log(`shot ${i + 1}: ${count} pictures`);
  }
  await page.context().browser().close();
}

const began = Date.now();
try {
  const { SHOTS, LENGTH } = await server.ssrLoadModule('/src/data/opening.ts');
  const cut = (t) => Math.round(t * fps);
  const shots = SHOTS.map(([from], i) => ({ i, from, count: cut(SHOTS[i + 1]?.[0] ?? LENGTH) - cut(from) }));
  const total = shots.reduce((s, x) => s + x.count, 0);
  const files = [];
  // The long ones first, so that nobody is left with one at the end.
  const left = shots.toSorted((a, b) => b.count - a.count);
  const [heard] = await Promise.all([sound(), ...Array.from({ length: Math.min(WORKERS, left.length) }, () => pictures(left, files))]);
  const list = join(work, 'list.txt');
  writeFileSync(list, files.map((f) => `file '${f.replaceAll('\\', '/')}'\n`).join(''));
  mkdirSync(dirname(out), { recursive: true });
  const black = join(work, 'black.mkv');
  await ffmpeg(['-f', 'lavfi', '-i', `color=black:s=${width}x${height}:r=${fps}:d=${TAIL}`, '-vf', 'format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-threads', '4', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', black]).done;
  writeFileSync(list, `file '${black.replaceAll('\\', '/')}'\n`, { flag: 'a' });
  await ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, ...heard.as, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af', `volume=${heard.louder.toFixed(2)}dB,afade=t=out:st=${(LENGTH + TAIL - 0.7).toFixed(2)}:d=0.7`, '-c:a', 'aac', '-b:a', '320k', '-movflags', '+faststart', out]).done;
  console.log(`${total} pictures of ${width} by ${height} in ${Math.round((Date.now() - began) / 1000)} s. Sound ${heard.loud} LUFS, peak ${heard.peak} dB, made ${heard.louder.toFixed(1)} dB louder.\n${out}`);
} finally {
  await Promise.all(browsers.map((b) => b.close().catch(() => {})));
  await server.close();
  rmSync(work, { recursive: true, force: true });
}
process.exit(0);
