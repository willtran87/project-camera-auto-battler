/** Teams worth building towards. The player can pin one, and rivals in the balance check follow them too. */
export interface TeamDef {
  id: string;
  name: string;
  /** What it does well, and what to watch out for. */
  text: string;
  /** Cameras in the order they matter. The first few already work on their own. */
  units: string[];
}

export const TEAMS: TeamDef[] = [
  { id: 'mirrors', name: 'Wall of mirrors', text: 'SLRs in front that refuse to fall over, with Cannon splash. Easy to start, because half of it is cheap.',
    units: ['aewon', 'kay1000', 'eff3', 'eoz5dee', 'ohem1', 'six45', 'wundx', 'six7', 'coolpicks', 'eozarr5'] },
  { id: 'bigfilm', name: 'Big film', text: 'Medium format hits harder than anything, but slowly. Hassleblads start half charged, so the first big hit comes early.',
    units: ['six7', 'kay1000', 'x2dee', 'instacks', 'geefx', 'six45', 'seeem500', 'xpann', 'twentybye', 'x100vee'] },
  { id: 'rolling', name: 'Always rolling', text: 'Cinema cameras that never stop using their abilities. Drones mark whoever should be hit next.',
    units: ['komoodo', 'superate', 'fxtree', 'miny4', 'mavick', 'inspyre', 'vrapture', 'brownee', 'karmah', 'karousel'] },
  { id: 'corner', name: 'Street corner', text: 'Rangefinders leap past the front row and take out the back one. Fragile if the fight drags on.',
    units: ['queue2', 'instacks', 'x100vee', 'soffort', 'quiksnapp', 'emm6', 'xpann', 'x2dee', 'geefx', 'rxhundo'] },
  { id: 'eyesup', name: 'Eyes up', text: 'Drones and action cameras. Short-range teams can hardly touch them, and stuns do nothing to a GoBro.',
    units: ['zero12', 'miny4', 'tuff', 'maxx', 'mavick', 'karmah', 'inspyre', 'nikkonoss', 'komoodo', 'vrapture'] },
  { id: 'pocket', name: 'Pocket money', text: 'Compacts that dodge most of what comes their way, with Sonnys that shoot faster and faster. Cheap to take to three stars.',
    units: ['rxhundo', 'tripp35', 'coolpicks', 'alfa7', 'queue2', 'eyetoi', 'fxtree', 'mewtwo', 'ohem1', 'eff3'] },
  { id: 'fridge', name: 'One for the fridge', text: 'Instants keep everybody healed while Fudgifilm abilities do the damage. Wins the long battles.',
    units: ['instacks', 'onestepp', 'quiksnapp', 'sxseventea', 'x100vee', 'soffort', 'geefx', 'twentybye', 'six7'] },
  { id: 'party', name: 'Party table', text: 'Toys with light leaks, webcams that charge everyone up. Every Kodakk that falls makes the rest quicker.',
    units: ['brownee', 'see920', 'funsavior', 'quiksnapp', 'eyetoi', 'superate', 'bryo', 'karousel', 'meetupp', 'rxhundo'] },
  { id: 'nomirrors', name: 'Nothing to flip', text: 'Mirrorless cameras firing nonstop behind three sturdy SLRs. Needs protecting, and worth it.',
    units: ['alfa7', 'aewon', 'kay1000', 'x2dee', 'eoz5dee', 'eozarr5', 'six7', 'zee9', 'ohem1', 'seeem500'] },
];
export const TEAM_BY_ID: Record<string, TeamDef> = Object.fromEntries(TEAMS.map((t) => [t.id, t]));
