import {
	choiceWith,
	clamp,
	randIntWith,
	truncGaussWith,
	type Rng,
} from "@fne/kernel";
import limitRating from "./limitRating.ts";
import { heightToInches } from "./heightToInches.ts";
import helpers from "../../util/helpers.ts";
import { POSITION_COUNTS, type PlayerRatings } from "@fne/football";

// Rating order matters, because each one draws from the rng
const BOOST_KEYS = [
	"hgt",
	"stre",
	"spd",
	"endu",
	"thv",
	"thp",
	"tha",
	"bsc",
	"elu",
	"rtr",
	"hnd",
	"rbk",
	"pbk",
	"pcv",
	"tck",
	"prs",
	"rns",
	"kpw",
	"kac",
	"ppw",
	"pac",
] as const;

type BoostKey = (typeof BOOST_KEYS)[number];

type RatingBoosts = Partial<Record<BoostKey, number>>;

const RUNNING_QB_PROBABILITY = 0.15;

// Key order matters here, because ratings are boosted in this order and each one draws from the rng
const RUNNING_QB_BOOSTS: RatingBoosts = {
	hgt: 0.9,
	spd: 1.25,
	thv: 0.85,
	thp: 2,
	tha: 1.5,
	bsc: 1,
	elu: 1.25,
	hnd: 0.25,
	tck: -1,
	prs: -1,
	rns: -1,
};

const POCKET_QB_BOOSTS: RatingBoosts = {
	hgt: 1,
	spd: 0.5,
	thv: 1,
	thp: 2,
	tha: 2,
	bsc: 0.25,
	elu: 0.25,
	hnd: 0.25,
	tck: -1,
	prs: -1,
	rns: -1,
};

const BOOSTS_BY_POSITION: Record<string, RatingBoosts> = {
	RB: {
		stre: 0.25,
		spd: 1.3,
		bsc: 1,
		elu: 1,
		rtr: 0.5,
		hnd: 0.5,
		tck: -1,
		prs: -1,
		rns: -1,
	},
	WR: {
		hgt: 1,
		spd: 1,
		elu: 0.5,
		rtr: 1,
		hnd: 1,
		rbk: -0.5,
		pbk: -0.5,
		tck: -1,
		prs: -1,
		rns: -1,
	},
	TE: {
		hgt: 1,
		stre: 0.7,
		spd: 0.5,
		elu: -0.5,
		rtr: 0.8,
		hnd: 0.8,
		rbk: 0.7,
		pbk: 0.7,
		tck: -1,
		prs: -1,
		rns: -1,
	},
	OL: {
		spd: -1.5,
		hgt: 1,
		stre: 1.25,
		rbk: 1.1,
		pbk: 1.1,
		elu: -1,
		bsc: -1,
		hnd: -1,
		tck: -1,
		prs: -1,
		rns: -1,
		rtr: -1,
	},
	DL: {
		spd: -0.5,
		hgt: 1.5,
		stre: 1.25,
		tck: 0.25,
		prs: 1.1,
		rns: 1.1,
		elu: -1,
		bsc: -1,
		hnd: -1,
		rtr: -1,
		rbk: -1,
		pbk: -1,
	},
	LB: {
		hgt: 0.5,
		stre: 0.5,
		spd: 0.25,
		pcv: 0.25,
		tck: 1,
		prs: 0.75,
		rns: 0.75,
		elu: -1,
		bsc: -1,
		hnd: -1,
		rtr: -0.75,
		rbk: -1,
		pbk: -1,
	},
	CB: {
		hgt: -0.5,
		spd: 1.2,
		pcv: 1.2,
		tck: -0.5,
		hnd: -0.5,
		elu: -1,
		bsc: -1,
		rtr: -0.25,
		rbk: -1,
		pbk: -1,
		prs: -1,
		rns: -1,
	},
	S: {
		hgt: -0.5,
		stre: 0.5,
		spd: 1,
		pcv: 0.75,
		tck: 0.75,
		prs: -0.5,
		hnd: -1,
		elu: -1,
		bsc: -1,
		rtr: -1,
		rbk: -1,
		pbk: -1,
	},
	K: {
		kpw: 1.75,
		kac: 1.25,
		ppw: 0.75,
		pac: 0.25,
		elu: -1,
		bsc: -1,
		hnd: -1,
		rtr: -1,
		tck: -1,
		prs: -1,
		rns: -1,
		rbk: -1,
		pbk: -1,
	},
	P: {
		ppw: 1.75,
		pac: 1.25,
		kpw: 0.75,
		kac: 0.25,
		elu: -1,
		bsc: -1,
		hnd: -1,
		rtr: -1,
		tck: -1,
		prs: -1,
		rns: -1,
		rbk: -1,
		pbk: -1,
	},
};

const getRatingsToBoost = (pos: string, rng: Rng): RatingBoosts => {
	if (pos === "QB") {
		// Running QB
		return rng() < RUNNING_QB_PROBABILITY
			? RUNNING_QB_BOOSTS
			: POCKET_QB_BOOSTS;
	}

	const boosts = BOOSTS_BY_POSITION[pos];
	if (!boosts) {
		throw new Error(`Invalid position "${pos}"`);
	}
	return boosts;
};

const initialRating = (rng: Rng) =>
	limitRating(truncGaussWith(rng, 10, 10, 0, 40));

const defaultOvrsOrPots = {
	QB: 0,
	RB: 0,
	WR: 0,
	TE: 0,
	OL: 0,
	DL: 0,
	LB: 0,
	CB: 0,
	S: 0,
	K: 0,
	P: 0,
	KR: 0,
	PR: 0,
};

type RawRatings = Record<BoostKey, number>;

// Ratings that can't go below a floor for the position
const POSITION_MINIMUMS: Record<string, RatingBoosts> = {
	RB: { elu: 50 },
	WR: { rtr: 50, hnd: 50 },
	TE: { stre: 40, rbk: 30 },
	OL: { stre: 60, rbk: 40, pbk: 40 },
	DL: { stre: 60, prs: 40, rns: 40 },
	LB: { tck: 50 },
	CB: { spd: 60 },
	S: { spd: 50 },
};

const drawRawRatings = (rng: Rng) =>
	Object.fromEntries(
		BOOST_KEYS.map((key) => [key, initialRating(rng)]),
	) as RawRatings;

const boostRatingsForPosition = (
	rawRatings: RawRatings,
	pos: string,
	rng: Rng,
) => {
	const ratingsToBoost = getRatingsToBoost(pos, rng);

	for (const [rating, factor] of helpers.entries(ratingsToBoost)) {
		if (factor !== undefined) {
			rawRatings[rating] = limitRating(
				(rawRatings[rating] += factor * truncGaussWith(rng, 10, 20, 10, 30)),
			);
		}
	}
};

const addKickingNoise = (rawRatings: RawRatings, pos: string, rng: Rng) => {
	if (pos !== "K" && pos !== "P" && rng() < 0.95) {
		rawRatings.kpw = randIntWith(rng, 0, 10);
		rawRatings.kac = randIntWith(rng, 0, 10);
		rawRatings.ppw = randIntWith(rng, 0, 10);
		rawRatings.pac = randIntWith(rng, 0, 10);
	}
};

const applyPositionMinimums = (rawRatings: RawRatings, pos: string) => {
	const minimums = POSITION_MINIMUMS[pos];
	if (!minimums) {
		return;
	}
	for (const [rating, minimum] of helpers.entries(minimums)) {
		if (minimum !== undefined) {
			rawRatings[rating] = clamp(rawRatings[rating], minimum, Infinity);
		}
	}
};

const addPotentialNoise = (rawRatings: RawRatings, rng: Rng) => {
	for (const rating of ["hgt", "spd"] as const) {
		rawRatings[rating] = limitRating(
			rawRatings[rating] + truncGaussWith(rng, 20, 10, 0, 40),
		);
	}

	rawRatings.endu = limitRating(
		rawRatings.endu + truncGaussWith(rng, 12.5, 10, 0, 25),
	);
	rawRatings.bsc = limitRating(
		rawRatings.bsc + truncGaussWith(rng, 10, 10, 0, 20),
	);
};

const drawPosition = (rng: Rng) =>
	choiceWith(rng, helpers.keys(POSITION_COUNTS), (pos) => POSITION_COUNTS[pos]);

const buildRatings = (rawRatings: RawRatings, pos: string, season: number) => ({
	...rawRatings,
	ovr: 0,
	pos,
	pot: 0,
	season,
	skills: [],
	ovrs: { ...defaultOvrsOrPots },
	pots: { ...defaultOvrsOrPots },
});

export const genBaseRatings = (
	season: number,
	rng: Rng = Math.random,
): {
	heightInInches: number;
	ratings: PlayerRatings;
} => {
	const pos = drawPosition(rng);
	const rawRatings = drawRawRatings(rng);
	boostRatingsForPosition(rawRatings, pos, rng);
	addKickingNoise(rawRatings, pos, rng);
	applyPositionMinimums(rawRatings, pos);
	addPotentialNoise(rawRatings, rng);

	const ratings = buildRatings(rawRatings, pos, season);
	return { heightInInches: heightToInches(ratings.hgt), ratings };
};
