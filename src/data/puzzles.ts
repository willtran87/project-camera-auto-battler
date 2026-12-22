import type { FighterSpec } from '../sim/combat';
import type { FeatureKind } from '../sim/combat';
import type { Star } from './types';

/** A battle that is lost unless it is set up right. The same set-up always ends the same way. */
export interface PuzzleDef {
  id: string;
  name: string;
  text: string;
  /** Shown when asked for, after a few tries. */
  hint: string;
  /** What you may use, and how many of them. */
  yours: { id: string; star: Star }[];
  slots: number;
  kit: string[];
  /** Cells are on their own home half. */
  theirs: Omit<FighterSpec, 'uid'>[];
  rule?: string;
  features?: { cell: number; kind: FeatureKind }[];
  seed: number;
}

export const PUZZLES: PuzzleDef[] = [
  {
    id: 'door', name: 'Somebody has to go first', text: 'Four of theirs come running. You have three cameras and one very heavy tripod.',
    hint: 'The Tuff can take a beating. Give it the tripod, and stand the other two well back.',
    yours: [{ id: 'tuff', star: 1 }, { id: 'rxhundo', star: 1 }, { id: 'coolpicks', star: 1 }], slots: 3, kit: ['carbontripod'], seed: 4535,
    theirs: [
      { id: 'brownee', star: 1, cell: 27, items: [] },
      { id: 'kay1000', star: 1, cell: 10, items: [] },
      { id: 'eoz5dee', star: 1, cell: 42, items: [] },
      { id: 'aewon', star: 1, cell: 19, items: [] },
    ],
  },
  {
    id: 'three', name: 'Pick three', text: 'Five cameras want to come along, and there is room for three.',
    hint: 'Two Sonnys make each other faster. Take the FX-Tree and the RX-Hundo, and keep them far apart.',
    yours: [{ id: 'rxhundo', star: 1 }, { id: 'eyetoi', star: 1 }, { id: 'fxtree', star: 1 }, { id: 'maxx', star: 1 }, { id: 'queue2', star: 1 }], slots: 3, kit: [], seed: 4411,
    theirs: [
      { id: 'eff3', star: 1, cell: 10, items: [] },
      { id: 'aewon', star: 1, cell: 3, items: [] },
      { id: 'six7', star: 1, cell: 32, items: [] },
      { id: 'instacks', star: 1, cell: 24, items: [] },
    ],
  },
  {
    id: 'reddot', name: 'The red dot', text: 'You have one sticker, and whoever wears it counts as a Leeka.',
    hint: 'Stick it on the Kay1000 and take both real Leekas. The Soffort can stand right at the front.',
    yours: [{ id: 'queue2', star: 1 }, { id: 'soffort', star: 1 }, { id: 'x100vee', star: 1 }, { id: 'kay1000', star: 2 }], slots: 3, kit: ['reddot'], seed: 2122,
    theirs: [
      { id: 'maxx', star: 1, cell: 10, items: [] },
      { id: 'tuff', star: 1, cell: 34, items: [] },
      { id: 'eoz5dee', star: 1, cell: 2, items: [] },
      { id: 'six7', star: 1, cell: 9, items: [] },
    ],
  },
  {
    id: 'behind', name: 'Behind you', text: 'Street photographers. The first thing they do is leap to your back row.',
    hint: 'They hit whoever stands at the back. Leave the GoBro and the Polaroyd there, and send the Cannon to the front.',
    yours: [{ id: 'eozarr5', star: 1 }, { id: 'onestepp', star: 1 }, { id: 'tuff', star: 1 }, { id: 'zero12', star: 1 }], slots: 4, kit: ['raincover'], seed: 6380,
    theirs: [
      { id: 'xpann', star: 1, cell: 27, items: [] },
      { id: 'x100vee', star: 1, cell: 18, items: [] },
      { id: 'emm6', star: 1, cell: 11, items: [] },
    ],
  },
  {
    id: 'shade', name: 'Marks on the paper', text: 'An apple box, a softbox, a patch of shade, and one grip to hand out.',
    hint: 'Whoever stands on the apple box hits harder. It is up at the front, so that is a place for the Cannon.',
    yours: [{ id: 'eoz5dee', star: 1 }, { id: 'ohem1', star: 1 }, { id: 'superate', star: 1 }], slots: 3, kit: ['grip'], features: [{ cell: 10, kind: 'shade' }, { cell: 33, kind: 'light' }, { cell: 19, kind: 'box' }], seed: 8893,
    theirs: [
      { id: 'alfa7', star: 1, cell: 40, items: [] },
      { id: 'zero12', star: 1, cell: 34, items: [] },
      { id: 'maxx', star: 1, cell: 35, items: [] },
      { id: 'geefx', star: 1, cell: 32, items: [] },
    ],
  },
  {
    id: 'rivals', name: "Two's company", text: 'Room for two, against four.',
    hint: 'Some cameras have a history together. Take the AE-Won and the Eff3, and give both pieces of kit to the AE-Won.',
    yours: [{ id: 'aewon', star: 2 }, { id: 'eff3', star: 2 }, { id: 'maxx', star: 1 }, { id: 'ohem1', star: 1 }, { id: 'x2dee', star: 1 }], slots: 2, kit: ['strap', 'uvfilter'], seed: 9058,
    theirs: [
      { id: 'eoz5dee', star: 1, cell: 35, items: [] },
      { id: 'tuff', star: 1, cell: 42, items: [] },
      { id: 'kay1000', star: 1, cell: 18, items: [] },
      { id: 'mavick', star: 1, cell: 0, items: [] },
    ],
  },
  {
    id: 'mute', name: 'Quiet on set', text: 'A film crew with loud ideas. Keep them from getting round to any of them.',
    hint: 'The Meetupp can hold everybody up. The fast memory card gets it there sooner. Bring the Six7 as well.',
    yours: [{ id: 'see920', star: 2 }, { id: 'bryo', star: 1 }, { id: 'meetupp', star: 1 }, { id: 'maxx', star: 1 }, { id: 'six7', star: 2 }], slots: 4, kit: ['grip', 'sdcard'], seed: 3136,
    theirs: [
      { id: 'inspyre', star: 1, cell: 33, items: [] },
      { id: 'fxtree', star: 2, cell: 24, items: [] },
      { id: 'komoodo', star: 2, cell: 41, items: [] },
      { id: 'superate', star: 2, cell: 25, items: [] },
    ],
  },
  {
    id: 'leap', name: 'Weightless', text: 'When it starts, everybody leaps into the other half. Mind who lands where.',
    hint: 'Somebody has to land in the thick of it. Give the Six45-Zee the weather housing, and bring the Nikkonoss too.',
    yours: [{ id: 'six45', star: 1 }, { id: 'nikkonoss', star: 1 }, { id: 'geefx', star: 1 }, { id: 'mavick', star: 1 }, { id: 'funsavior', star: 2 }], slots: 4, kit: ['housing', 'speedlight'], rule: 'lowgrav', seed: 4908,
    theirs: [
      { id: 'eff3', star: 2, cell: 35, items: [] },
      { id: 'aewon', star: 2, cell: 18, items: [] },
      { id: 'quiksnapp', star: 2, cell: 25, items: [] },
      { id: 'ohem1', star: 1, cell: 16, items: [] },
      { id: 'karousel', star: 1, cell: 1, items: [] },
    ],
  },
  {
    id: 'glass', name: 'All at once', text: 'They heal each other faster than you can hurt one of them.',
    hint: 'So hurt all of them together. The Mew-II flashes the whole table. Give it the tele zoom and put it at the very back.',
    yours: [{ id: 'mewtwo', star: 1 }, { id: 'zee9', star: 1 }, { id: 'tuff', star: 2 }, { id: 'coolpicks', star: 2 }, { id: 'zero12', star: 2 }], slots: 4, kit: ['instantback', 'tele', 'speedlight'], rule: 'golden', seed: 8132,
    theirs: [
      { id: 'sxseventea', star: 2, cell: 41, items: [] },
      { id: 'twentybye', star: 1, cell: 33, items: [] },
      { id: 'instacks', star: 2, cell: 32, items: [] },
      { id: 'onestepp', star: 2, cell: 35, items: [] },
    ],
  },
  {
    id: 'alone', name: 'On your own', text: 'One camera against six, but it may have everything in the bag.',
    hint: 'Take the Wun-DeeEx. Put it low down at the front, and see that the strap and the lens cloth are among its kit.',
    yours: [{ id: 'xpann', star: 1 }, { id: 'emm6', star: 1 }, { id: 'wundx', star: 1 }], slots: 1, kit: ['strap', 'nifty', 'grip', 'raincover', 'tripod', 'cloth'], seed: 8837,
    theirs: [
      { id: 'brownee', star: 1, cell: 34, items: [] },
      { id: 'eyetoi', star: 1, cell: 33, items: [] },
      { id: 'miny4', star: 2, cell: 17, items: [] },
      { id: 'tuff', star: 2, cell: 43, items: [] },
      { id: 'kay1000', star: 2, cell: 2, items: [] },
      { id: 'ohem1', star: 1, cell: 40, items: [] },
    ],
  },
  {
    id: 'wardrobe', name: 'The wardrobe', text: 'The big one from the studio, a good deal bigger than usual, and it has brought its film.',
    hint: 'The sandbag belongs on the Six45-Zee, near the top of the paper. Both Cannons come along.',
    yours: [{ id: 'eoz5dee', star: 1 }, { id: 'six45', star: 1 }, { id: 'ohem1', star: 1 }, { id: 'sxseventea', star: 1 }, { id: 'eozarr5', star: 1 }, { id: 'funsavior', star: 2 }], slots: 4, kit: ['luckystrap', 'sandbag', 'beautydish'], seed: 9652,
    theirs: [
      { id: 'sinnar', star: 2, cell: 35, items: [] },
      { id: 'rolly', star: 3, cell: 43, items: [] },
      { id: 'rolly', star: 1, cell: 42, items: [] },
      { id: 'rolly', star: 2, cell: 3, items: [] },
      { id: 'rolly', star: 2, cell: 34, items: [] },
    ],
  },
  {
    id: 'house', name: 'Full house', text: 'Eight of theirs, six of yours, and four pieces of kit.',
    hint: 'Three Drones or three Action cameras are worth more than one more big name. Keep the Karmah back a little, and give the ring flash to somebody who will live to use it.',
    yours: [{ id: 'wundx', star: 1 }, { id: 'seeem500', star: 1 }, { id: 'karmah', star: 2 }, { id: 'tuff', star: 2 }, { id: 'twentybye', star: 1 }, { id: 'geefx', star: 1 }, { id: 'miny4', star: 2 }], slots: 6, kit: ['propellers', 'digiback', 'monopod', 'ringflash'], seed: 660,
    theirs: [
      { id: 'inspyre', star: 1, cell: 24, items: ['grip'] },
      { id: 'eoz5dee', star: 2, cell: 11, items: ['uvfilter'] },
      { id: 'wundx', star: 1, cell: 2, items: ['uvfilter'] },
      { id: 'xpann', star: 2, cell: 18, items: ['grip'] },
      { id: 'six45', star: 2, cell: 27, items: ['speedlight'] },
      { id: 'zee9', star: 1, cell: 33, items: ['uvfilter'] },
      { id: 'aewon', star: 2, cell: 42, items: [] },
      { id: 'mavick', star: 2, cell: 9, items: ['speedlight'] },
    ],
  },
];
