export type BrandId =
  | 'cannon' | 'nikkon' | 'sonny' | 'fudgifilm' | 'leeka' | 'hassleblad'
  | 'polaroyd' | 'gobro' | 'redd' | 'pentacks' | 'olympuss' | 'kodakk' | 'djeye' | 'loggitek';

export type ClassId =
  | 'slr' | 'mirrorless' | 'compact' | 'rangefinder' | 'medium' | 'instant' | 'action' | 'cinema'
  | 'drone' | 'toy' | 'webcam';

export type TraitId = BrandId | ClassId;
export type Star = 1 | 2 | 3;
export type PerStar = [number, number, number];

export interface UnitDef {
  id: string;
  name: string;
  /** Wild things, such as the boss, belong to no brand. */
  brand: BrandId | null;
  classes: ClassId[];
  cost: 1 | 2 | 3 | 4 | 5;
  hp: number;
  atk: number;
  /** Attacks per second. */
  speed: number;
  range: number;
  armor: number;
  coat: number;
  /** Exposure needed to use the ability, and how much the unit starts a battle with. */
  mana: number;
  startMana: number;
  ability: {
    name: string;
    /** {key} is replaced with the value for the unit's current star level. */
    text: string;
    values: Record<string, PerStar>;
  };
  /** How much larger than a normal camera it stands. */
  big?: number;
}

export interface TraitLevel {
  need: number;
  text: string;
  /** Takes every member there is, or close to it. Shown in its own style. */
  rare?: boolean;
}

export interface TraitDef {
  id: TraitId;
  name: string;
  kind: 'brand' | 'class';
  text: string;
  levels: TraitLevel[];
}

export interface ItemDef {
  id: string;
  name: string;
  text: string;
  /** The two pieces it is made from, if it can't be found on its own. */
  from?: [string, string];
  /** A trait the camera wearing it counts towards from then on. */
  gives?: TraitId;
}

/** Something chosen from three: a perk for the run, or an assignment for the next rounds. */
export interface ChoiceDef {
  id: string;
  name: string;
  text: string;
}
