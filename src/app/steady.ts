/**
 * Decides when a computer can't keep up, slowly on purpose. A hiccup never counts: the picture has to
 * have been slow for most of half a minute before anything is given up, and whatever turns out not to
 * help is given back and left alone.
 */

/** Slower than this, in milliseconds between two pictures, and movement stops looking smooth. */
const SLOW = 23;
/** Seconds that are judged together, and how many of those in a row have to be slow. */
const WINDOW = 8;
const ENOUGH = 3;
/** Longer gaps than this are the browser or the computer doing something else. */
const HICCUP = 250;
/** By how much giving something up has to shorten the gaps to have been worth it. */
const WORTH = 0.88;
/** The most there is to give up. */
const MOST = 2;

/** `change` means `level` is different now, `helped` that the last change was worth it. */
export type Verdict = 'change' | 'helped' | null;

export class Steady {
  private gaps: number[] = [];
  private time = 0;
  private slow: number[] = [];
  /** The typical gap before the last change, while waiting to see if it helped, and the level then. */
  private before = 0;
  private kept: number;

  /** `level` is how much has been given up, and `done` that there is no point in trying any more. */
  constructor(public level = 0, public done = false) {
    this.kept = level;
  }

  /** `gap` is the time since the last picture. */
  frame(gap: number): Verdict {
    if (this.done || gap > HICCUP || gap <= 0) return null;
    this.gaps.push(gap);
    this.time += gap / 1000;
    if (this.time < WINDOW) return null;
    const middle = this.gaps.sort((a, b) => a - b)[this.gaps.length >> 1];
    this.skip();
    if (this.before) return this.judge(middle);
    if (middle <= SLOW) {
      this.slow = [];
      return null;
    }
    this.slow.push(middle);
    if (this.slow.length < ENOUGH) return null;
    if (this.level === MOST) {
      this.done = true;
      return null;
    }
    this.before = this.slow.reduce((a, b) => a + b) / this.slow.length;
    this.slow = [];
    this.level++;
    return 'change';
  }

  private judge(middle: number): Verdict {
    if (middle < this.before * WORTH) {
      this.before = 0;
      this.kept = this.level;
      return 'helped';
    }
    if (this.level < MOST) this.level++;
    else {
      // Something else holds it back, such as a screen that only shows thirty pictures a second.
      this.level = this.kept;
      this.done = true;
    }
    return 'change';
  }

  /** Forget what was being measured, because the picture has just changed completely. */
  skip() {
    this.gaps = [];
    this.time = 0;
  }
}
