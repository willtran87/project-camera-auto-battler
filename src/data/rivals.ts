import type { TraitId } from './types';

/** How a rival spends: fast levels early, reroll hunts for three-star cameras, greedy saves for interest. */
export type Style = 'steady' | 'fast' | 'reroll' | 'greedy';

export interface RivalDef {
  id: string;
  name: string;
  avatar: string;
  likes: TraitId[];
  style: Style;
  /** What the scouting card says about them. */
  habit: string;
  /** Said before a battle with you, after beating you, after losing to you, and on the way out. */
  meet: string[];
  win: string[];
  lose: string[];
  out: string;
}

export const RIVALS: RivalDef[] = [
  { id: 'brenda', name: 'Bokeh Brenda', avatar: 'geefx', likes: ['fudgifilm', 'medium'], style: 'greedy',
    habit: 'Saves every coin, then buys the biggest sensor in the shop.',
    meet: ["I'll be the sharp one. You're the background.", 'Hold still. This only takes f/1.2 seconds.'],
    win: ['Lovely. Completely out of focus.', 'You blend in so nicely back there.'],
    lose: ['Fine. I was shooting wide open.', "That wasn't creamy at all."], out: 'And so I fade softly into the background.' },
  { id: 'pete', name: 'Pixel-Peeper Pete', avatar: 'alfa7', likes: ['sonny', 'mirrorless'], style: 'fast',
    habit: 'Levels up before anyone else. Loves Mirrorless and Sonny.',
    meet: ["I've read the charts. You lose at 400%.", 'Zoom in. No, further. There: your mistake.'],
    win: ['As the graphs predicted.', 'Corner to corner, a win.'],
    lose: ['Sample variation. Obviously.', "I'll be posting about this."], out: 'I demand a firmware update.' },
  { id: 'gus', name: 'Golden Hour Gus', avatar: 'aewon', likes: ['cannon', 'slr'], style: 'steady',
    habit: 'Never rushes. Builds a wall of SLRs with Cannons behind it.',
    meet: ["We've got about eleven minutes of good light.", 'Relax. The sun does most of the work.'],
    win: ['Beautiful. Just beautiful.', 'Told you. Wait for the light.'],
    lose: ['Ah, clouds.', "There's always tomorrow evening."], out: "Well, that's the sun down." },
  { id: 'dot', name: 'Darkroom Dot', avatar: 'kay1000', likes: ['pentacks', 'slr', 'medium'], style: 'reroll',
    habit: 'Keeps buying cheap cameras until they reach three stars.',
    meet: ['Lights off, please.', "Don't open the door. I'm winning in here."],
    win: ['Developed nicely.', 'Two minutes in the fixer for you.'],
    lose: ['Somebody opened the door.', 'Fogged. The whole roll.'], out: 'Leave the red light on for me.' },
  { id: 'iso', name: 'Sir ISO', avatar: 'zee9', likes: ['nikkon', 'mirrorless'], style: 'greedy',
    habit: 'Rich, patient, and saving up for a Zee9.',
    meet: ['Sir ISO, 102,400 of that name.', 'I can see you perfectly well in the dark.'],
    win: ['A clean result. No noise.', 'One simply turns it up.'],
    lose: ['Rather grainy, that.', 'My butler was holding it wrong.'], out: 'One retires to base sensitivity.' },
  { id: 'sid', name: 'Selfie Stick Sid', avatar: 'maxx', likes: ['gobro', 'action', 'drone'], style: 'fast',
    habit: 'All action, all the time. Comes out swinging early.',
    meet: ['Smile! No, behind me. Further. Perfect.', 'Hit subscribe before I hit you.'],
    win: ['That is SO going in the reel.', 'Main character stuff.'],
    lose: ["Delete that. Delete that!", 'We can fix it in the edit.'], out: 'Link in bio. Bye.' },
  { id: 'flash', name: 'Auntie Flash', avatar: 'sxseventea', likes: ['polaroyd', 'instant'], style: 'reroll',
    habit: 'Hands out prints to everybody. Hard to kill, never in a hurry.',
    meet: ['Everybody squeeze in, dear.', "Oh, you've grown. Say cheese."],
    win: ['One for the fridge.', "Don't blink next time, love."],
    lose: ['Oh, well done you.', 'My thumb was in it anyway.'], out: 'Take some prints home with you, dear.' },
  { id: 'rodrigo', name: 'Raw Rodrigo', avatar: 'komoodo', likes: ['redd', 'cinema'], style: 'greedy',
    habit: 'Waits for cinema cameras. Dangerous once the REDDs arrive.',
    meet: ['Quiet on set.', "This scene is where you lose. We'll do it in one take."],
    win: ['Cut. Print it.', 'That was your big scene? Oh.'],
    lose: ['Who wrote this?', "We'll go again after lunch."], out: 'Roll the credits.' },
  { id: 'len', name: 'Lens Cap Len', avatar: 'emm6', likes: ['leeka', 'rangefinder'], style: 'steady',
    habit: 'Sends Rangefinders over the top. Guard your back row.',
    meet: ["Is this thing on? It's very dark.", 'Decisive moment coming up. Any minute.'],
    win: ['Oh! The cap was off this time.', 'Got it. I think. Did I get it?'],
    lose: ['Ah. The cap was on.', 'Thirty-six pictures of nothing.'], out: 'I really should have checked the cap.' },
  { id: 'mildred', name: 'Medium Mildred', avatar: 'seeem500', likes: ['hassleblad', 'medium'], style: 'greedy',
    habit: 'Twelve frames a roll, none wasted. Big damage, late.',
    meet: ['I only get twelve of these. You get one.', 'Mirror up. Breathe out.'],
    win: ['Frame seven. Lovely.', 'Square, sharp, finished.'],
    lose: ['That one was for the bin.', 'I shall load another back.'], out: 'Dark slide in. Good night.' },
  { id: 'tina', name: 'Tripod Tina', avatar: 'ohem1', likes: ['olympuss', 'slr', 'action'], style: 'steady',
    habit: 'Solid as they come. Lots of armor.',
    meet: ["Level. Locked. Let's go.", "I'm not moving. You will be."],
    win: ['Rock steady.', 'Three legs good.'],
    lose: ['Somebody kicked a leg.', 'I felt a wobble.'], out: 'Folding up.' },
  { id: 'bob', name: 'Buffering Bob', avatar: 'bryo', likes: ['loggitek', 'webcam', 'sonny'], style: 'steady',
    habit: 'Webcams that charge each other up and drain you dry.',
    meet: ['Can everyone see my... can... every...', 'You go. No, you go. Sorry, you go.'],
    win: ['Great call, everyone.', "Let's take that offline."],
    lose: ["You're breaking up.", 'I was on mute the whole time.'], out: 'Bob has left the meeting.' },
  { id: 'dave', name: 'Disposable Dave', avatar: 'funsavior', likes: ['kodakk', 'toy', 'compact'], style: 'reroll',
    habit: 'Cheap cameras, lots of them. Gets faster as they fall.',
    meet: ['These cost me nine quid.', "Don't worry, I've got thirty more."],
    win: ['Nine quid! And it won!', "Wait till you see how it turns out. In a week."],
    lose: ["That's fine. It's disposable.", 'Winding on.'], out: "I'll drop these at the chemist." },
  { id: 'faye', name: 'Fly-Away Faye', avatar: 'mavick', likes: ['djeye', 'drone', 'cinema'], style: 'fast',
    habit: 'Drones, early and often. Short-range cameras struggle to reach them.',
    meet: ["Look up. No, up.", 'You look very small from here.'],
    win: ['Lovely view of you losing.', 'Coming in to land.'],
    lose: ['Low battery. Returning to home.', "It's in a tree. It's fine."], out: 'Signal lost.' },
];
export const RIVAL_BY_ID: Record<string, RivalDef> = Object.fromEntries(RIVALS.map((r) => [r.id, r]));
