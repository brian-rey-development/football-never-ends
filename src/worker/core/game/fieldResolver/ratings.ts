import type { FieldPlayer, Position } from "@fne/field";
import { clamp } from "@fne/kernel";
import { RATING_NORMS, type RatedComposite } from "./ratingNorms.ts";
import type { Fielded } from "./slots.ts";

// The means and spreads the field engine's own rosters are drawn from, so a league average player moves as its did
const SPREAD = 0.055;
const SPEED_SPREAD = 0.16;
const LIMITS = { min: 0.5, max: 0.97 };
const MEANS = {
	thr: 0.8,
	hands: 0.8,
	elu: 0.72,
	blk: 0.76,
	shed: 0.75,
	tkl: 0.76,
	cov: 0.76,
	kick: 0.8,
};
const BACK_ELUSIVENESS = 0.08;
const BASE_SPEED: Record<Position, number> = {
	QB: 8.3,
	RB: 9.6,
	FB: 8.5,
	WR: 9.85,
	TE: 8.95,
	OL: 7.25,
	DE: 8.5,
	DT: 7.7,
	LB: 8.9,
	CB: 9.9,
	S: 9.6,
	K: 7.4,
	P: 7.4,
};
const JERSEYS = 100;

type PlayType = "pass" | "run";

const zScore = ({ player, from }: Fielded, key: RatedComposite) => {
	const [mean, deviation] = RATING_NORMS[from][key];
	return deviation > 0 ? (player.compositeRating[key] - mean) / deviation : 0;
};

const rating = (spot: Fielded, key: RatedComposite, mean: number) =>
	clamp(mean + zScore(spot, key) * SPREAD, LIMITS.min, LIMITS.max);

const blocking = (spot: Fielded, playType: PlayType) => ({
	blk: rating(
		spot,
		playType === "pass" ? "passBlocking" : "runBlocking",
		MEANS.blk,
	),
	shed: rating(
		spot,
		playType === "pass" ? "passRushing" : "runStopping",
		MEANS.shed,
	),
});

const elusiveness = (pos: Position) =>
	MEANS.elu + (pos === "RB" ? BACK_ELUSIVENESS : 0);

export const toFieldPlayer = (
	spot: Fielded,
	playType: PlayType,
): FieldPlayer => {
	const { player, pos } = spot;
	return {
		id: player.id,
		num: player.id % JERSEYS,
		name: player.name,
		pos,
		spd: BASE_SPEED[pos] + zScore(spot, "speed") * SPEED_SPREAD,
		thr: rating(spot, "passingAccuracy", MEANS.thr),
		hands: rating(spot, "catching", MEANS.hands),
		elu: rating(spot, "rushing", elusiveness(pos)),
		tkl: rating(spot, "tackling", MEANS.tkl),
		cov: rating(spot, "passCoverage", MEANS.cov),
		kick: rating(spot, "kickingAccuracy", MEANS.kick),
		...blocking(spot, playType),
	};
};
