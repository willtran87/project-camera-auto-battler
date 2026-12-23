// Runs the Blender build scripts headless, splitting the work across processes, then packs the
// models for the game (scripts/pack-models.mjs).
//   npm run models                     everything
//   npm run models -- cameras          one script: cameras, items, cards, props, fx, life, people, opening, arena, sets, icon,
//                                    or vista: the skies and ground of the opening film, some minutes on a graphics card
//   npm run models -- cameras aewon    one or more ids
//   npm run models -- cameras --no-render aewon   skip portrait renders
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const WORKERS = Number(process.env.BLENDER_WORKERS ?? 4);

function findBlender() {
  if (process.env.BLENDER) return process.env.BLENDER;
  const base = 'C:\\Program Files\\Blender Foundation';
  if (existsSync(base)) {
    for (const v of readdirSync(base).sort().reverse()) {
      const exe = join(base, v, 'blender.exe');
      if (existsSync(exe)) return exe;
    }
  }
  return 'blender';
}

/** Every id a build script registers, read from its decorators. */
function idsIn(file) {
  return [...readFileSync(file, 'utf8').matchAll(/^@(?:cam|item|card|prop|rival|scene)\('([^']+)'/gm)].map((m) => m[1]);
}

const blender = findBlender();

function run(file, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(blender, ['--background', '--factory-startup', '--python-exit-code', '1', '--python', file, '--', ...args], { cwd: root });
    let log = '';
    const take = (chunk) => {
      log += chunk;
      for (const line of String(chunk).split(/\r?\n/)) if (line.startsWith('BUILT')) console.log(line);
    };
    p.stdout.on('data', take);
    p.stderr.on('data', take);
    p.on('error', () => reject(new Error(`Could not start Blender (${blender}). Set the BLENDER environment variable to blender.exe.`)));
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(log.split(/\r?\n/).slice(-25).join('\n')))));
  });
}

const [which, ...rest] = process.argv.slice(2);
const flags = rest.filter((a) => a.startsWith('--'));
const wanted = rest.filter((a) => !a.startsWith('--'));
let failed = false;

async function build(scripts) {
  const jobs = [];
  for (const s of scripts) {
    const file = join(root, 'blender', `build_${s}.py`);
    const ids = wanted.length ? wanted : idsIn(file);
    if (!ids.length) {
      jobs.push(() => run(file, flags));
      continue;
    }
    const n = s === 'vista' ? 1 : Math.min(WORKERS, ids.length);
    for (let i = 0; i < n; i++) jobs.push(() => run(file, [...flags, ...ids.filter((_, j) => j % n === i)]));
  }
  await Promise.all(
    Array.from({ length: WORKERS }, async () => {
      while (jobs.length) {
        try {
          await jobs.shift()();
        } catch (e) {
          failed = true;
          console.error(e.message);
        }
      }
    }),
  );
}

if (which) await build([which]);
else {
  await build(['cameras', 'items', 'cards', 'props', 'fx', 'life', 'people', 'opening', 'arena']);
  // The studio's picture is taken of the finished arena, so the sets wait for it.
  if (!failed) await build(['sets', 'icon']);
  // Each of these pictures wants the graphics card to itself.
  if (!failed) await build(['vista']);
}
if (failed) process.exit(1);
if (!['items', 'cards', 'icon', 'vista'].includes(which)) {
  const pack = spawn(process.execPath, [join(root, 'node_modules', 'vite-node', 'dist', 'cli.mjs'), join(root, 'scripts', 'pack-models.mjs')], { cwd: root, stdio: 'inherit' });
  pack.on('close', (code) => process.exit(code ?? 1));
}
