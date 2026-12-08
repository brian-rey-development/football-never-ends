import type { SnapSetup } from "../snap/types.ts";
import type { FieldPlayer, Position } from "../types.ts";

const RATING = 0.76;

const player = (id: number, pos: Position, spd: number): FieldPlayer => ({
	id,
	num: id % 100,
	name: `${pos} ${id}`,
	pos,
	spd,
	thr: RATING,
	hands: RATING,
	elu: RATING,
	blk: RATING,
	shed: RATING,
	tkl: RATING,
	cov: RATING,
	kick: RATING,
});

const unit = (first: number, spots: [Position, number][]): FieldPlayer[] =>
	spots.map(([pos, spd], i) => player(first + i, pos, spd));

const LINE: [Position, number][] = Array.from({ length: 5 }, () => ["OL", 7.3]);

export const OFFENSE = unit(1, [
	["QB", 8.3],
	["RB", 9.6],
	["WR", 9.95],
	["WR", 9.85],
	["WR", 9.75],
	["TE", 8.95],
	...LINE,
]);

export const DEFENSE = unit(101, [
	["DE", 8.5],
	["DT", 7.7],
	["DT", 7.7],
	["DE", 8.5],
	["LB", 8.95],
	["LB", 8.9],
	["CB", 9.8],
	["CB", 9.95],
	["CB", 9.9],
	["S", 9.6],
	["S", 9.45],
]);

export const testSetup = (over: Partial<SnapSetup> = {}): SnapSetup => ({
	offense: OFFENSE,
	defense: DEFENSE,
	play: "iz",
	coverage: "c3",
	mirror: 1,
	yardLine: 25,
	toGo: 10,
	down: 1,
	seed: 1,
	...over,
});
