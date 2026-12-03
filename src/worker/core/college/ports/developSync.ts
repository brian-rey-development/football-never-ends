import { clamp, last, type Rng } from "@fne/kernel";
import { NOT_REAL_POSITIONS } from "../../../../common/constants.ts";
import { POSITIONS, ovr, potEstimator } from "@fne/football";
import type { PlayerRatings } from "@fne/football";
import type { PlayerWithoutKey } from "../../../../common/types/player.ts";
import { developSeason } from "../../player/developSeason.ts";
import genWeight from "../../player/genWeight.ts";
import skills from "../../player/skills.ts";

// player.develop awaits a lookup that only real players need, and college work must stay synchronous inside its seeded stream. These functions call the same building blocks in the same order, and developSync.test.ts requires equal results.

const MAX_WEIGHT_CHANGE = 10;
const PEAK_AGE = 29;

type RatingsByPosition = Record<string, number>;

// What rating a player reads of his row, which is less than a whole row
export type RatedRow = Pick<PlayerWithoutKey, "pos" | "born" | "ratings">;

const positionOvrs = (ratings: PlayerRatings) =>
	Object.fromEntries(
		POSITIONS.map((pos) => [pos, ovr(ratings, pos)]),
	) as RatingsByPosition;

const potential = (current: number, age: number, pos: string, rng: Rng) => {
	if (age >= PEAK_AGE) {
		return current;
	}
	const estimate = potEstimator(current, age, pos, rng);
	return current > estimate ? current : clamp(Math.round(estimate), 0, 100);
};

const bestPosition = (ovrs: RatingsByPosition) => {
	const real = POSITIONS.filter((pos) => !NOT_REAL_POSITIONS.has(pos));
	return real.reduce((best, pos) => (ovrs[pos]! > ovrs[best]! ? pos : best));
};

const ratePositions = (
	p: RatedRow,
	ratings: PlayerRatings,
	age: number,
	rng: Rng,
) => {
	const ovrs = positionOvrs(ratings);
	const pots = Object.fromEntries(
		POSITIONS.map((pos) => [pos, potential(ovrs[pos]!, age, pos, rng)]),
	);
	const pos = typeof p.pos === "string" ? p.pos : bestPosition(ovrs);
	Object.assign(ratings, { ovrs, pots, pos, ovr: ovrs[pos], pot: pots[pos] });
};

const limitedWeight = (old: number, target: number) =>
	clamp(target, old - MAX_WEIGHT_CHANGE, old + MAX_WEIGHT_CHANGE);

const updateWeight = (
	p: PlayerWithoutKey,
	ratings: PlayerRatings,
	rng: Rng,
) => {
	const target = genWeight(
		ratings.hgt,
		(ratings as PlayerRatings & { stre: number }).stre,
		ratings.pos,
		rng,
	);
	p.weight = p.ratings.length <= 1 ? target : limitedWeight(p.weight, target);
};

const ageAt = (p: RatedRow, ratings: PlayerRatings) =>
	ratings.season - p.born.year;

// What player.develop does for zero seasons
export const rateSync = (p: RatedRow, rng: Rng) => {
	const ratings = last(p.ratings);
	ratePositions(p, ratings, ageAt(p, ratings), rng);
	ratings.skills = skills(ratings);
};

const assertDevelopable = (p: PlayerWithoutKey) => {
	if (p.srID) {
		throw new Error("A real player cannot develop in the college league");
	}
	if (last(p.ratings).locked) {
		throw new Error("Locked ratings cannot develop in the college league");
	}
};

// What player.develop(p, 1, false, coachingLevel) does, on the last ratings row
export const developSync = (
	p: PlayerWithoutKey,
	coachingLevel: number,
	rng: Rng,
) => {
	assertDevelopable(p);
	const ratings = last(p.ratings);
	const age = ageAt(p, ratings);
	developSeason(ratings, age, coachingLevel, undefined, rng);
	ratePositions(p, ratings, age, rng);
	updateWeight(p, ratings, rng);
	ratings.skills = skills(ratings);
};
