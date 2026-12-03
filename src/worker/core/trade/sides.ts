// A trade has two sides, the user's team first
export type Side = 0 | 1;
export type TradePair<T> = [T, T];

export const SIDES = [0, 1] as const;

export const otherSide = (j: Side): Side => (j === 0 ? 1 : 0);
