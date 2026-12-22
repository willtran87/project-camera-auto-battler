/** Health at which it starts to feel close. */
export const DANGER = 25;
export const CONFETTI = ['#d4322c', '#f7c51e', '#2c6fc4', '#46944a', '#fdfefe', '#b04797'];

export const shuffle = <T>(list: T[]): T[] => {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};
export const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
