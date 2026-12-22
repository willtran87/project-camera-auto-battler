import * as THREE from 'three';
import type { SetId } from '../data/choices';
import { Person } from '../render/person';
import type { Team } from '../sim/combat';
import type { App } from './app';

/** Where the person you are up against stands: at the far edge of the paper, clear of what each place has there. */
const SPOT: Record<SetId, [number, number]> = { studio: [6.9, -5.7], street: [7.6, -5.75], beach: [4.4, -5.75], moon: [7, -5.75], concert: [7, -5.75], safari: [5.6, -5.75] };

/** While you shop the view is closer, and the only place you would see them is the far corner of the paper. */
const CORNER: [number, number] = [8.3, -4.75];

/** Your next opponent in person, watching from the far side of the table and minding how it goes. */
export class Company {
  private who: Person | null = null;
  private want: { id: string; spot: [number, number] } | null = null;
  /** A round that has been decided leaves them that way until the table is cleared. */
  private settled = false;
  private readonly at = new THREE.Vector3();

  constructor(private readonly app: App) {}

  /** Ask somebody over, or nobody. Whoever is here already walks to where they are wanted. */
  seat(id: string | null, set: SetId, shopping = false) {
    const spot = shopping ? CORNER : SPOT[set];
    if (id !== null && this.who && id === this.want?.id && !this.settled) {
      this.want = { id, spot };
      return this.who.walkTo(...spot);
    }
    this.leave();
    this.want = id === null ? null : { id, spot };
    this.arrive();
  }

  private arrive() {
    const { stage } = this.app;
    if (!this.want || this.who || !stage.lively || !stage.side.has(`rival_${this.want.id}`)) return;
    this.who = new Person(this.want.id, stage.side);
    this.who.stand(...this.want.spot);
    this.who.feel('wave', 1.7);
    this.settled = false;
  }

  private leave() {
    this.who?.dispose();
    this.who = null;
  }

  clear() {
    this.leave();
    this.want = null;
  }

  get here() {
    return this.who?.id ?? null;
  }

  /** Something in a battle that they won't leave without comment. Their own team is always 1. */
  felt(what: 'down' | 'signature' | 'end', team: Team | null, where: THREE.Vector3 | null) {
    if (!this.who || this.settled) return;
    const theirs = team === 1;
    if (what === 'end') {
      this.settled = true;
      if (team === null) this.who.feel('gasp', 2, 'groan');
      else this.who.feel(theirs ? 'cheer' : 'groan', theirs ? 9 : 1.6, theirs ? 'clap' : 'sulk');
      return;
    }
    if (what === 'signature') this.who.feel(theirs ? 'cheer' : 'gasp', 1.3);
    else this.who.feel(theirs ? 'groan' : 'clap', 1.2);
    if (where) this.at.copy(where);
    this.who.watch(where && this.at);
  }

  /** Something you did in the shop. */
  impressed(much: boolean) {
    this.who?.feel(much ? 'gasp' : 'nod', much ? 2 : 1.1);
  }

  update(dt: number) {
    if (!this.who) return this.arrive();
    if (!this.app.stage.lively) return this.leave();
    const { battle } = this.app.arena;
    if (battle && !battle.combat.over) this.who.watch(battle.middle(this.at));
    else if (!battle) this.who.watch(null);
    this.who.update(dt);
  }
}
