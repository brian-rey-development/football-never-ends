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

type Blend = readonly (readonly [RatedComposite, number])[];

// The field has one number where the sampled game weighs several skills, so each number blends them
const PASSER: Blend = [
	["passingAccuracy", 0.5],
	["passingDeep", 0.25],
	["passingVision", 0.25],
];
const IN_THE_POCKET: Blend = [
	["rushing", 0.5],
	["avoidingSacks", 0.5],
];
const ON_A_ROUTE: Blend = [
	["speed", 0.6],
	["gettingOpen", 0.4],
];
const RECEIVERS: ReadonlySet<Position> = new Set(["WR", "TE", "RB", "FB"]);

const blended = (spot: Fielded, blend: Blend) =>
	blend.reduce((sum, [key, weight]) => sum + zScore(spot, key) * weight, 0);

const around = (mean: number, z: number) =>
	clamp(mean + z * SPREAD, LIMITS.min, LIMITS.max);

const rating = (spot: Fielded, key: RatedComposite, mean: number) =>
	around(mean, zScore(spot, key));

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

const elusiveness = (spot: Fielded, playType: PlayType) =>
	around(
		MEANS.elu + (spot.pos === "RB" ? BACK_ELUSIVENESS : 0),
		spot.pos === "QB" && playType === "pass"
			? blended(spot, IN_THE_POCKET)
			: zScore(spot, "rushing"),
	);

const speed = (spot: Fielded, playType: PlayType) =>
	BASE_SPEED[spot.pos] +
	SPEED_SPREAD *
		(playType === "pass" && RECEIVERS.has(spot.pos)
			? blended(spot, ON_A_ROUTE)
			: zScore(spot, "speed"));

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
		spd: speed(spot, playType),
		thr: around(MEANS.thr, blended(spot, PASSER)),
		hands: rating(spot, "catching", MEANS.hands),
		elu: elusiveness(spot, playType),
		tkl: rating(spot, "tackling", MEANS.tkl),
		cov: rating(spot, "passCoverage", MEANS.cov),
		kick: rating(spot, "kickingAccuracy", MEANS.kick),
		...blocking(spot, playType),
	};
};
