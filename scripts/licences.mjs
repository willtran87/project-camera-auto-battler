/** Everything in the finished game that somebody else made, with its licence. The build writes this next to the game. */
import { readFileSync } from 'node:fs';

const PARTS = [
  ['Three.js: draws the models', 'node_modules/three/LICENSE'],
  ['Barlow Semi Condensed: the lettering (in the medium weight, the hinting of i and j was removed)', 'node_modules/@fontsource/barlow-semi-condensed/LICENSE'],
  ['DSEG: the displays', 'node_modules/dseg/DSEG-LICENSE.txt'],
  ['Barlow Condensed: lettering on the models', 'blender/fonts/sans-LICENSE.txt'],
  ['Kaushan Script: script lettering on the models', 'blender/fonts/script-LICENSE.txt'],
  ['Zilla Slab: slab lettering on the models', 'blender/fonts/slab-LICENSE.txt'],
  ['Krona One: wide lettering on the models', 'blender/fonts/wide-LICENSE.txt'],
];

export function licences() {
  const line = '='.repeat(78);
  return [
    'Autofocus is a parody. No camera maker had anything to do with it or has approved it.',
    'Its models and pictures were made in Blender. These parts of it are the work of others:',
    ...PARTS.map(([what, file]) => `\n${line}\n${what}\n${line}\n\n${readFileSync(file, 'utf8').replaceAll('\r', '').trim()}`),
    '',
  ].join('\n');
}
