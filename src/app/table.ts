import type { OwnedUnit, Spot } from '../game/state';

/** Whoever looks after the cameras on the table: the shop during a run, or the test table. The hands and the keyboard work the same on both. */
export interface Table {
  /** The camera whose details are open. */
  selected: number | null;
  readonly canAct: boolean;
  /** Whether a camera is there to be looked at, not moved. */
  fixed?(uid: number): boolean;
  unit(uid: number): OwnedUnit | undefined;
  unitAt(spot: Spot): OwnedUnit | undefined;
  spots(): Spot[];
  /** Show a camera's details, or stop. */
  select(uid: number | null): void;
  /** Move a camera. Returns what is wrong with that, if anything. */
  move(uid: number, to: Spot): string | null;
  /** Take a camera off the table: sell it, or put it away. */
  sell(uid: number): void;
  /** What letting go of a camera over the interface would do. */
  sellText(uid: number): string;
  refresh(): void;
  changed(): void;
}

export const sameSpot = (a: Spot, b: Spot) => ('cell' in a ? 'cell' in b && a.cell === b.cell : 'bench' in b && a.bench === b.bench);
