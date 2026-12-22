/**
 * Checks the game, builds it, and packs it up ready to hand over: `npm run release`.
 *
 *   release/autofocus-<version>.zip          the game by itself, for any web host or a site such as itch.io
 *   release/autofocus-<version>-server.zip   the game with its own server, for playing with friends and the daily board
 *
 * Nothing is uploaded. `-- --quick` leaves out the tests.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { zip } from './zip.mjs';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const run = (what, ...args) => {
  console.log(`${what}...`);
  const r = spawnSync(process.execPath, args, { stdio: 'inherit' });
  if (r.status !== 0) {
    console.error(`\n${what} failed, so nothing was packed.`);
    process.exit(1);
  }
};
const under = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name)).sort();
const read = (dir, as) => under(dir).map((f) => [join(as, relative(dir, f)).replaceAll('\\', '/'), readFileSync(f)]);

run('Checking types', 'node_modules/typescript/bin/tsc', '--noEmit');
if (!process.argv.includes('--quick')) run('Running every test', 'node_modules/vitest/vitest.mjs', 'run', '--project', 'rules', '--project', 'browser');
run('Building', 'node_modules/vite/bin/vite.js', 'build', '--logLevel', 'warn');
if (!process.env.SITE) console.log('SITE is not set, so links to the game will show no picture. See RELEASE.md.');

rmSync('release', { recursive: true, force: true });
mkdirSync('release');
const game = read('dist', '');
const start = `Autofocus ${version}, with its own server.\n\nNeeds Node 20 or later, and nothing else.\n\n  node server/server.mjs                   only for this computer\n  node server/server.mjs --host 0.0.0.0    for everyone who can reach it\n\nThen open http://localhost:5311. The other options are at the top of server/server.mjs.\n`;
const packs = {
  [`autofocus-${version}.zip`]: game,
  [`autofocus-${version}-server.zip`]: [['START.txt', Buffer.from(start)], ['package.json', Buffer.from('{ "type": "module" }\n')], ['server/server.mjs', readFileSync('server/server.mjs')], ...game.map(([f, d]) => [`dist/${f}`, d])],
};
for (const [name, files] of Object.entries(packs)) {
  const data = zip(files);
  writeFileSync(join('release', name), data);
  console.log(`release/${name}: ${files.length} files, ${(data.length / 1e6).toFixed(1)} MB`);
}
