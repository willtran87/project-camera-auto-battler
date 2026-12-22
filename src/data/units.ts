import type { UnitDef } from './types';

const MELEE = 1;

export const UNITS: UnitDef[] = [
  // ---------------------------------------------------------------- 1 gold
  {
    id: 'aewon', name: 'Cannon AE-Won', brand: 'cannon', classes: ['slr'], cost: 1,
    hp: 690, atk: 56, speed: 0.65, range: MELEE, armor: 35, coat: 25, mana: 60, startMana: 0,
    ability: {
      name: 'Shutter priority',
      text: 'Attacks {haste}% faster for 4 seconds. Each hit in that time heals it for {heal}.',
      values: { haste: [50, 60, 80], heal: [30, 45, 70] },
    },
  },
  {
    id: 'rxhundo', name: 'Sonny RX-Hundo', brand: 'sonny', classes: ['compact'], cost: 1,
    hp: 510, atk: 47, speed: 0.75, range: 4, armor: 20, coat: 20, mana: 50, startMana: 0,
    ability: {
      name: 'Pocket burst',
      text: 'Fires 3 quick shots at its target for {dmg} flash damage each.',
      values: { dmg: [70, 105, 165] },
    },
  },
  {
    id: 'instacks', name: 'Fudgifilm Instacks Minnie', brand: 'fudgifilm', classes: ['instant'], cost: 1,
    hp: 560, atk: 44, speed: 0.7, range: 3, armor: 25, coat: 25, mana: 60, startMana: 20,
    ability: {
      name: 'Print and share',
      text: 'Hands a print to the ally with the least health, healing it for {heal}.',
      values: { heal: [205, 310, 490] },
    },
  },
  {
    id: 'onestepp', name: 'Polaroyd OneStepp', brand: 'polaroyd', classes: ['instant'], cost: 1,
    hp: 620, atk: 45, speed: 0.6, range: 2, armor: 35, coat: 35, mana: 70, startMana: 20,
    ability: {
      name: 'Shake it',
      text: 'Shields itself and its two nearest allies for {shield} for 4 seconds.',
      values: { shield: [130, 195, 320] },
    },
  },
  {
    id: 'zero12', name: 'GoBro Zero12', brand: 'gobro', classes: ['action'], cost: 1,
    hp: 680, atk: 45, speed: 0.6, range: MELEE, armor: 45, coat: 35, mana: 70, startMana: 20,
    ability: {
      name: 'HyperSmoove',
      text: 'Gains a {shield} shield for 4 seconds and takes 20% less damage while it lasts.',
      values: { shield: [215, 325, 520] },
    },
  },
  {
    id: 'kay1000', name: 'Pentacks Kay1000', brand: 'pentacks', classes: ['slr'], cost: 1,
    hp: 720, atk: 56, speed: 0.6, range: MELEE, armor: 40, coat: 25, mana: 60, startMana: 10,
    ability: {
      name: 'Student discount',
      text: 'Bonks its target for {dmg} shot damage and stuns it for {stun} seconds.',
      values: { dmg: [150, 225, 360], stun: [1.2, 1.4, 1.8] },
    },
  },

  // ---------------------------------------------------------------- 2 gold
  {
    id: 'coolpicks', name: 'Nikkon Coolpicks P-Thou', brand: 'nikkon', classes: ['compact'], cost: 2,
    hp: 570, atk: 52, speed: 0.7, range: 6, armor: 20, coat: 20, mana: 80, startMana: 20,
    ability: {
      name: 'Moon shot',
      text: 'Zooms all the way in on the farthest enemy and hits it for {dmg} flash damage.',
      values: { dmg: [290, 435, 690] },
    },
  },
  {
    id: 'eff3', name: 'Nikkon Eff3', brand: 'nikkon', classes: ['slr'], cost: 2,
    hp: 780, atk: 62, speed: 0.65, range: MELEE, armor: 45, coat: 30, mana: 60, startMana: 0,
    ability: {
      name: 'Motor drive',
      text: 'Hits its target 5 times in a burst for {dmg} shot damage each, stripping 5 armor per hit.',
      values: { dmg: [62, 93, 150] },
    },
  },
  {
    id: 'alfa7', name: 'Sonny Alfa 7', brand: 'sonny', classes: ['mirrorless'], cost: 2,
    hp: 640, atk: 58, speed: 0.75, range: 4, armor: 20, coat: 20, mana: 60, startMana: 0,
    ability: {
      name: 'Eye autofocus',
      text: 'For 4 seconds its attacks always crit and deal {bonus} extra flash damage.',
      values: { bonus: [48, 72, 116] },
    },
  },
  {
    id: 'queue2', name: 'Leeka Queue2', brand: 'leeka', classes: ['rangefinder', 'compact'], cost: 2,
    hp: 640, atk: 58, speed: 0.75, range: MELEE, armor: 30, coat: 30, mana: 50, startMana: 0,
    ability: {
      name: 'Macro mode',
      text: 'Gets uncomfortably close, dealing {dmg} flash damage and healing itself for half of that.',
      values: { dmg: [180, 270, 440] },
    },
  },
  {
    id: 'komoodo', name: 'REDD Komoodo', brand: 'redd', classes: ['cinema'], cost: 2,
    hp: 640, atk: 45, speed: 0.65, range: 3, armor: 30, coat: 25, mana: 70, startMana: 10,
    ability: {
      name: 'Rolling shutter',
      text: 'Sends a skewed wave through its target, dealing {dmg} flash damage to every enemy in line and slowing their attacks by 30% for 3 seconds.',
      values: { dmg: [200, 300, 480] },
    },
  },
  {
    id: 'six7', name: 'Pentacks Six7', brand: 'pentacks', classes: ['medium'], cost: 2,
    hp: 750, atk: 70, speed: 0.5, range: 3, armor: 30, coat: 30, mana: 70, startMana: 20,
    ability: {
      name: 'Mirror thunk',
      text: 'Its enormous mirror slams up: {dmg} flash damage to the target and everything beside it, with a {stun} second stun.',
      values: { dmg: [170, 255, 410], stun: [0.8, 0.9, 1.1] },
    },
  },
  {
    id: 'tuff', name: 'Olympuss Tuff', brand: 'olympuss', classes: ['action'], cost: 2,
    hp: 800, atk: 48, speed: 0.6, range: MELEE, armor: 45, coat: 45, mana: 80, startMana: 20,
    ability: {
      name: 'Fully submersible',
      text: 'Heals {heal} over 3 seconds and gains 40 armor and coating for 4 seconds.',
      values: { heal: [270, 405, 650] },
    },
  },

  // ---------------------------------------------------------------- 3 gold
  {
    id: 'eoz5dee', name: 'Cannon EOZ 5Dee', brand: 'cannon', classes: ['slr'], cost: 3,
    hp: 930, atk: 72, speed: 0.65, range: MELEE, armor: 50, coat: 40, mana: 70, startMana: 10,
    ability: {
      name: 'Full frame',
      text: 'Deals {dmg} shot damage to every adjacent enemy and strips 20 armor from them.',
      values: { dmg: [240, 360, 580] },
    },
  },
  {
    id: 'fxtree', name: 'Sonny FX-Tree', brand: 'sonny', classes: ['cinema'], cost: 3,
    hp: 700, atk: 50, speed: 0.65, range: 4, armor: 25, coat: 25, mana: 75, startMana: 25,
    ability: {
      name: 'Low-contrast fog',
      text: 'Fills the busiest spot with flat grey fog for 4 seconds: {dmg} flash damage each second and 30% slower attacks.',
      values: { dmg: [80, 120, 200] },
    },
  },
  {
    id: 'x100vee', name: 'Fudgifilm X-100Vee', brand: 'fudgifilm', classes: ['rangefinder'], cost: 3,
    hp: 850, atk: 72, speed: 0.8, range: MELEE, armor: 35, coat: 35, mana: 60, startMana: 0,
    ability: {
      name: 'Film simulation',
      text: 'Strikes for {dmg} flash damage, then attacks 50% faster for 4 seconds.',
      values: { dmg: [230, 345, 560] },
    },
  },
  {
    id: 'x2dee', name: 'Hassleblad X2Dee', brand: 'hassleblad', classes: ['medium', 'mirrorless'], cost: 3,
    hp: 730, atk: 70, speed: 0.55, range: 5, armor: 25, coat: 25, mana: 90, startMana: 20,
    ability: {
      name: '100 megapickles',
      text: 'Exposes everything in a line across the whole board for {dmg} flash damage.',
      values: { dmg: [390, 585, 940] },
    },
  },
  {
    id: 'sxseventea', name: 'Polaroyd SX-Seventea', brand: 'polaroyd', classes: ['instant'], cost: 3,
    hp: 740, atk: 48, speed: 0.65, range: 3, armor: 30, coat: 35, mana: 80, startMana: 30,
    ability: {
      name: 'Unfold',
      text: 'Heals every ally within 2 hexes for {heal} and clears their stuns.',
      values: { heal: [170, 255, 420] },
    },
  },
  {
    id: 'maxx', name: 'GoBro Maxx', brand: 'gobro', classes: ['action'], cost: 3,
    hp: 940, atk: 55, speed: 0.6, range: MELEE, armor: 50, coat: 50, mana: 100, startMana: 40,
    ability: {
      name: '360 slam',
      text: 'Sees everything. Deals {dmg} flash damage to enemies within 2 hexes and stuns them for {stun} seconds.',
      values: { dmg: [130, 195, 320], stun: [1.2, 1.4, 1.8] },
    },
  },
  {
    id: 'ohem1', name: 'Olympuss OhEm-1', brand: 'olympuss', classes: ['slr'], cost: 3,
    hp: 760, atk: 60, speed: 0.7, range: 3, armor: 35, coat: 30, mana: 65, startMana: 0,
    ability: {
      name: 'Zooko zap',
      text: 'Lightning jumps between up to 4 enemies for {dmg} flash damage each.',
      values: { dmg: [170, 255, 415] },
    },
  },

  // ---------------------------------------------------------------- 4 gold
  {
    id: 'eozarr5', name: 'Cannon EOZ Arr5', brand: 'cannon', classes: ['mirrorless'], cost: 4,
    hp: 870, atk: 80, speed: 0.8, range: 5, armor: 30, coat: 30, mana: 70, startMana: 0,
    ability: {
      name: '8K until it overheats',
      text: 'Attacks 100% faster for 5 seconds with {bonus} extra flash damage per hit. Then it overheats and shuts down for 1 second.',
      values: { bonus: [56, 84, 190] },
    },
  },
  {
    id: 'geefx', name: 'Fudgifilm GeeFX 100', brand: 'fudgifilm', classes: ['medium'], cost: 4,
    hp: 900, atk: 72, speed: 0.55, range: 4, armor: 35, coat: 35, mana: 100, startMana: 30,
    ability: {
      name: 'Hundred mega blast',
      text: 'Overexposes the busiest area, dealing {dmg} flash damage within 2 hexes.',
      values: { dmg: [280, 420, 1000] },
    },
  },
  {
    id: 'emm6', name: 'Leeka Emm6', brand: 'leeka', classes: ['rangefinder'], cost: 4,
    hp: 960, atk: 86, speed: 0.85, range: MELEE, armor: 40, coat: 40, mana: 60, startMana: 10,
    ability: {
      name: 'Decisive moment',
      text: 'One perfect frame for {dmg} shot damage, doubled if the target is below 40% health. A knockout refills its exposure.',
      values: { dmg: [240, 360, 900] },
    },
  },

  // ---------------------------------------------------------------- 5 gold
  {
    id: 'zee9', name: 'Nikkon Zee9', brand: 'nikkon', classes: ['mirrorless'], cost: 5,
    hp: 920, atk: 84, speed: 0.9, range: 5, armor: 40, coat: 40, mana: 80, startMana: 0,
    ability: {
      name: '120 frames a second',
      text: 'Sprays 16 frames across random enemies for {dmg} shot damage each.',
      values: { dmg: [68, 102, 360] },
    },
  },
  {
    id: 'seeem500', name: 'Hassleblad 500 See/Em', brand: 'hassleblad', classes: ['medium'], cost: 5,
    hp: 1000, atk: 82, speed: 0.6, range: 4, armor: 45, coat: 45, mana: 110, startMana: 40,
    ability: {
      name: 'One giant leap',
      text: 'Switches off gravity around the busiest spot. Enemies within 2 hexes float for {stun} seconds, then land for {dmg} flash damage.',
      values: { dmg: [290, 435, 1600], stun: [1.6, 1.9, 4] },
    },
  },
  {
    id: 'vrapture', name: 'REDD V-Rapture', brand: 'redd', classes: ['cinema'], cost: 5,
    hp: 1050, atk: 70, speed: 0.65, range: 3, armor: 50, coat: 50, mana: 110, startMana: 40,
    ability: {
      name: "Director's cut",
      text: 'Yells cut. Every enemy takes {dmg} flash damage and every ally gains 20 exposure.',
      values: { dmg: [190, 285, 1200] },
    },
  },
  // ---------------------------------------------------------------- film, flight and video calls
  {
    id: 'brownee', name: 'Kodakk Brownee', brand: 'kodakk', classes: ['toy'], cost: 1,
    hp: 690, atk: 50, speed: 0.6, range: MELEE, armor: 40, coat: 30, mana: 60, startMana: 0,
    ability: {
      name: 'Say cheese',
      text: 'Hits its target for {dmg} shot damage, makes it attack 30% slower for 3 seconds, and heals for {heal}.',
      values: { dmg: [110, 165, 265], heal: [90, 135, 215] },
    },
  },
  {
    id: 'see920', name: 'Loggitek See-920', brand: 'loggitek', classes: ['webcam'], cost: 1,
    hp: 490, atk: 42, speed: 0.7, range: 4, armor: 20, coat: 25, mana: 60, startMana: 10,
    ability: {
      name: "You're on mute",
      text: 'Hits its target for {dmg} flash damage. The target gains no exposure for 3 seconds.',
      values: { dmg: [155, 232, 375] },
    },
  },
  {
    id: 'tripp35', name: 'Olympuss Tripp 35', brand: 'olympuss', classes: ['compact'], cost: 1,
    hp: 540, atk: 46, speed: 0.7, range: 3, armor: 25, coat: 25, mana: 55, startMana: 10,
    ability: {
      name: 'Needs no battery',
      text: 'Hits its target for {dmg} flash damage and gives its two nearest allies 15 exposure.',
      values: { dmg: [170, 255, 410] },
    },
  },
  {
    id: 'miny4', name: 'DJEye Miny 4', brand: 'djeye', classes: ['drone'], cost: 2,
    hp: 560, atk: 50, speed: 0.75, range: 3, armor: 20, coat: 25, mana: 60, startMana: 10,
    ability: {
      name: 'Orbit shot',
      text: 'Hits its target for {dmg} flash damage, then dodges 60% of attacks for 3 seconds.',
      values: { dmg: [200, 300, 480] },
    },
  },
  {
    id: 'eyetoi', name: 'Sonny EyeToi', brand: 'sonny', classes: ['webcam'], cost: 2,
    hp: 560, atk: 50, speed: 0.7, range: 4, armor: 20, coat: 25, mana: 70, startMana: 20,
    ability: {
      name: 'Wave your arms',
      text: 'Hits its target and every enemy next to it for {dmg} flash damage.',
      values: { dmg: [140, 210, 340] },
    },
  },
  {
    id: 'funsavior', name: 'Kodakk FunSavior', brand: 'kodakk', classes: ['toy'], cost: 2,
    hp: 680, atk: 55, speed: 0.65, range: 2, armor: 30, coat: 30, mana: 70, startMana: 20,
    ability: {
      name: 'Left on every table',
      text: 'Goes round the party, healing your three most hurt cameras for {heal} each.',
      values: { heal: [110, 165, 265] },
    },
  },
  {
    id: 'soffort', name: 'Leeka Soffort', brand: 'leeka', classes: ['instant'], cost: 2,
    hp: 670, atk: 50, speed: 0.7, range: 3, armor: 25, coat: 30, mana: 70, startMana: 20,
    ability: {
      name: 'Mint condition',
      text: 'Hands a print to the ally with the highest attack. It attacks {haste}% faster for 4 seconds.',
      values: { haste: [75, 105, 160] },
    },
  },
  {
    id: 'quiksnapp', name: 'Fudgifilm QuikSnapp', brand: 'fudgifilm', classes: ['toy'], cost: 2,
    hp: 530, atk: 52, speed: 0.75, range: 4, armor: 20, coat: 20, mana: 60, startMana: 0,
    ability: {
      name: 'Twenty-seven exposures',
      text: 'Winds and snaps {shots} times at random enemies for {dmg} flash damage each.',
      values: { shots: [5, 6, 8], dmg: [55, 80, 125] },
    },
  },
  {
    id: 'mavick', name: 'DJEye Mavick 3', brand: 'djeye', classes: ['drone'], cost: 3,
    hp: 720, atk: 64, speed: 0.75, range: 4, armor: 30, coat: 30, mana: 75, startMana: 15,
    ability: {
      name: 'Three lenses',
      text: 'Fires at three different enemies for {dmg} flash damage each.',
      values: { dmg: [210, 315, 505] },
    },
  },
  {
    id: 'karmah', name: 'GoBro Karmah', brand: 'gobro', classes: ['drone', 'action'], cost: 3,
    hp: 810, atk: 56, speed: 0.65, range: 2, armor: 35, coat: 35, mana: 90, startMana: 30,
    ability: {
      name: 'Crash landing',
      text: 'Drops onto the busiest group for {dmg} shot damage and stuns everyone caught for {stun} seconds.',
      values: { dmg: [190, 285, 455], stun: [1, 1.2, 1.6] },
    },
  },
  {
    id: 'bryo', name: 'Loggitek Bryo', brand: 'loggitek', classes: ['webcam'], cost: 3,
    hp: 720, atk: 52, speed: 0.65, range: 4, armor: 25, coat: 35, mana: 90, startMana: 30,
    ability: {
      name: 'Screen share',
      text: 'Gives your whole team a {shield} shield for 4 seconds.',
      values: { shield: [115, 172, 280] },
    },
  },
  {
    id: 'superate', name: 'Kodakk Super-Ate', brand: 'kodakk', classes: ['cinema'], cost: 3,
    hp: 760, atk: 60, speed: 0.7, range: 3, armor: 30, coat: 25, mana: 70, startMana: 20,
    ability: {
      name: 'Home movie',
      text: 'Rolls on its target for 3 seconds, dealing {dmg} flash damage in all and healing for half of it.',
      values: { dmg: [360, 540, 865] },
    },
  },
  {
    id: 'xpann', name: 'Hassleblad XPann', brand: 'hassleblad', classes: ['rangefinder'], cost: 4,
    hp: 960, atk: 78, speed: 0.8, range: MELEE, armor: 40, coat: 40, mana: 75, startMana: 10,
    ability: {
      name: 'Panorama',
      text: 'Sweeps everything within 2 hexes for {dmg} shot damage.',
      values: { dmg: [210, 315, 700] },
    },
  },
  {
    id: 'inspyre', name: 'DJEye Inspyre 3', brand: 'djeye', classes: ['drone', 'cinema'], cost: 4,
    hp: 860, atk: 74, speed: 0.7, range: 5, armor: 35, coat: 35, mana: 100, startMana: 30,
    ability: {
      name: 'Establishing shot',
      text: 'Flies a line over the table: {dmg} flash damage to every enemy in it, who then take 20% more damage for 4 seconds.',
      values: { dmg: [280, 420, 950] },
    },
  },
  {
    id: 'twentybye', name: 'Polaroyd Twenty-By', brand: 'polaroyd', classes: ['instant', 'medium'], cost: 5,
    hp: 1150, atk: 76, speed: 0.5, range: 3, armor: 50, coat: 50, mana: 115, startMana: 40, big: 1.12,
    ability: {
      name: 'Two hundred pounds',
      text: 'Drops an enormous print on the busiest spot for {dmg} flash damage, and heals your team for {heal}.',
      values: { dmg: [280, 420, 1400], heal: [130, 195, 600] },
    },
  },
  // ---------------------------------------------------------------- the expensive shelf
  {
    id: 'six45', name: 'Pentacks Six45-Zee', brand: 'pentacks', classes: ['slr', 'medium'], cost: 4,
    hp: 1020, atk: 74, speed: 0.6, range: MELEE, armor: 50, coat: 40, mana: 85, startMana: 25,
    ability: {
      name: 'Mirror lock-up',
      text: 'Braces for 2.5 seconds, taking 40% less damage. Then the mirror comes down: {dmg} shot damage to everyone beside it, plus half of what it soaked up.',
      values: { dmg: [240, 360, 850] },
    },
  },
  {
    id: 'meetupp', name: 'Loggitek MeetUpp', brand: 'loggitek', classes: ['webcam'], cost: 4,
    hp: 860, atk: 66, speed: 0.7, range: 4, armor: 35, coat: 40, mana: 95, startMana: 30,
    ability: {
      name: 'This could have been an email',
      text: 'Calls the {n} nearest enemies into a meeting. They sit there for {stun} seconds, lose 30 exposure and take {dmg} flash damage.',
      values: { n: [2, 3, 5], stun: [1.4, 1.7, 3], dmg: [180, 270, 700] },
    },
  },
  {
    id: 'nikkonoss', name: 'Nikkon Nikkonoss V', brand: 'nikkon', classes: ['action'], cost: 4,
    hp: 1000, atk: 72, speed: 0.7, range: MELEE, armor: 50, coat: 45, mana: 80, startMana: 20,
    ability: {
      name: 'Fifty metres down',
      text: 'Floods the hexes around it for 4 seconds. Enemies in the water take {dmg} flash damage a second and attack 40% slower, and it heals {heal}.',
      values: { dmg: [85, 128, 330], heal: [240, 360, 900] },
    },
  },
  {
    id: 'wundx', name: 'Cannon EOZ Wun-DeeEx', brand: 'cannon', classes: ['slr'], cost: 5,
    hp: 1180, atk: 92, speed: 0.75, range: MELEE, armor: 60, coat: 50, mana: 90, startMana: 30,
    ability: {
      name: 'Press pass',
      text: 'Barges over to the enemy with the highest attack, dealing {dmg} shot damage to everyone it lands beside and shielding itself for {shield}.',
      values: { dmg: [300, 450, 1500], shield: [280, 420, 1200] },
    },
  },
  {
    id: 'karousel', name: 'Kodakk Karousel', brand: 'kodakk', classes: ['toy'], cost: 5,
    hp: 980, atk: 74, speed: 0.65, range: 4, armor: 40, coat: 45, mana: 85, startMana: 30, big: 1.08,
    ability: {
      name: 'Next slide, please',
      text: 'Shows one slide after another. The volcano: {dmg} flash damage to every enemy. The family: heals your team for {heal}. The dog: your team attacks 45% faster for 4 seconds.',
      values: { dmg: [165, 248, 1100], heal: [140, 210, 700] },
    },
  },
  {
    id: 'mewtwo', name: 'Olympuss Mew-II', brand: 'olympuss', classes: ['compact'], cost: 5,
    hp: 900, atk: 80, speed: 0.9, range: 3, armor: 35, coat: 35, mana: 85, startMana: 20,
    ability: {
      name: 'Everyone wants one',
      text: 'Flashes the whole table: {dmg} flash damage to every enemy, who miss every attack for {blind} seconds.',
      values: { dmg: [170, 255, 1000], blind: [1.6, 2, 4] },
    },
  },
];

/** Things you meet in special rounds. They are never for sale. */
export const WILD: UnitDef[] = [
  {
    id: 'rolly', name: 'Loose roll', brand: null, classes: [], cost: 1,
    hp: 420, atk: 40, speed: 0.75, range: MELEE, armor: 10, coat: 10, mana: 70, startMana: 0,
    ability: {
      name: 'Unspool',
      text: 'Whips its target with film for {dmg} flash damage.',
      values: { dmg: [90, 140, 220] },
    },
  },
  {
    id: 'sinnar', name: 'The Sinnar 8x10', brand: null, classes: [], cost: 5,
    hp: 5200, atk: 150, speed: 0.55, range: 2, armor: 45, coat: 45, mana: 100, startMana: 30, big: 1.9,
    ability: {
      name: 'Movements',
      text: 'Tilts the whole table: {dmg} flash damage to every enemy within 3 hexes, and a stun for {stun} seconds.',
      values: { dmg: [150, 260, 420], stun: [0.8, 1, 1.3] },
    },
  },
  {
    id: 'obscura', name: 'The Obscura', brand: null, classes: [], cost: 5,
    hp: 4700, atk: 120, speed: 0.6, range: 4, armor: 35, coat: 60, mana: 90, startMana: 20, big: 1.9,
    ability: {
      name: 'Upside down',
      text: 'Turns the enemy team back to front, so the last row stands first, and deals {dmg} flash damage to all of them.',
      values: { dmg: [110, 190, 320] },
    },
  },
  {
    id: 'durzt', name: 'The Durzt 138', brand: null, classes: [], cost: 5,
    hp: 4600, atk: 115, speed: 0.55, range: 3, armor: 50, coat: 40, mana: 85, startMana: 35, big: 1.9,
    ability: {
      name: 'Blow-up',
      text: 'Shines through one of its own and enlarges it: fully healed, with twice the health and attack. With nobody left it enlarges itself a little. Enemies near it take {dmg} flash damage.',
      values: { dmg: [90, 160, 280] },
    },
  },
  {
    id: 'panopticam', name: 'The Panopticam', brand: null, classes: [], cost: 5,
    hp: 4400, atk: 130, speed: 0.65, range: 5, armor: 40, coat: 40, mana: 80, startMana: 20, big: 1.9,
    ability: {
      name: 'Area closed',
      text: 'Fences off the {n} enemies that have dealt the most damage for {stun} seconds, empties their exposure, and hits them for {dmg} flash damage.',
      values: { n: [2, 3, 3], dmg: [160, 270, 450], stun: [2.4, 2.8, 3.2] },
    },
  },
];

export const UNIT_BY_ID: Record<string, UnitDef> = Object.fromEntries([...UNITS, ...WILD].map((u) => [u.id, u]));

export function unitDef(id: string): UnitDef {
  const def = UNIT_BY_ID[id];
  if (!def) throw new Error(`Unknown unit "${id}"`);
  return def;
}
