import { clamp } from "@fne/kernel";
import { COMPOSITE_WEIGHTS } from "../constants.ts";
import type { Position, RatingKey } from "../types.ts";
import { compositeRating } from "./compositeRating.ts";

const info: Record<Position, Record<string, [number, number]>> = {
	QB: {
		passingAccuracy: [3, 1],
		passingDeep: [3, 1],
		passingVision: [3, 1],
		athleticism: [1, 1],
		rushing: [1, 1],
		avoidingSacks: [1, 1],
		ballSecurity: [1, 1],
		constant0: [-1.25, 1],
	},
	RB: {
		rushing: [10, 1],
		catching: [2, 1],
		gettingOpen: [1, 1],
		passBlocking: [1, 1],
		runBlocking: [1, 1],
		ballSecurity: [1, 1],
		constant0: [-1.25, 1],
	},
	WR: {
		catching: [5, 1],
		gettingOpen: [5, 1],
		rushing: [1, 1],
		ballSecurity: [1, 1],
		constant0: [1.25, 1],
	},
	TE: {
		catching: [2, 1],
		gettingOpen: [2, 1],
		passBlocking: [2, 1],
		runBlocking: [2, 1],
		constant0: [-0.525, 1],
	},
	OL: {
		passBlocking: [3, 1],
		runBlocking: [3, 1],
		constant0: [0.75, 1],
	},
	DL: {
		passRushing: [5, 1],
		runStopping: [5, 1],
		tackling: [1, 1],
		constant0: [0.25, 1],
	},
	LB: {
		passRushing: [2, 1],
		runStopping: [2, 1],
		passCoverage: [1, 1],
		tackling: [4, 1],
		constant0: [-0.75, 1],
	},
	CB: {
		passCoverage: [4.2, 1],
		constant0: [1, 1],
	},
	S: {
		passCoverage: [2, 1],
		tackling: [1, 1],
		constant0: [0.1, 1],
	},
	K: {
		kickingPower: [1, 1],
		kickingAccuracy: [1, 1],
	},
	P: {
		puntingPower: [1, 1],
		puntingAccuracy: [1, 1],
	},
	KR: {
		speed: [4, 1],
		rushing: [-0.5, 1],
		ballSecurity: [1, 1],
	},
	PR: {
		speed: [4, 1],
		rushing: [-0.5, 1],
		ballSecurity: [2, 1],
	},
};

type Term = {
	compositeWeight: (typeof COMPOSITE_WEIGHTS)[string] | undefined;
	coeff: number;
	power: number;
	powerFactor: number;
};

// Precomputed so ovr only needs to compute the composite ratings actually used by a position, since this is called a lot (for every position, every time a player develops)
const termsByPos: Record<string, { terms: Term[]; sumCoeffs: number }> = {};
for (const [pos, posInfo] of Object.entries(info)) {
	const terms: Term[] = [];
	let sumCoeffs = 0;
	for (const [key, [coeff, power]] of Object.entries(posInfo)) {
		// undefined means constant0
		let compositeWeight;
		if (key !== "constant0") {
			compositeWeight = COMPOSITE_WEIGHTS[key];
			if (!compositeWeight) {
				throw new Error(`Unknown composite rating "${key}"`);
			}
		}
		terms.push({
			compositeWeight,
			coeff,
			power,
			powerFactor: 100 / 100 ** power,
		});
		sumCoeffs += coeff;
	}
	termsByPos[pos] = { terms, sumCoeffs };
}

type OvrRatings = Record<RatingKey, number> & { pos: string };

const weightedTermsScore = (ratings: OvrRatings, pos2: string) => {
	let r = 0;

	if (Object.hasOwn(termsByPos, pos2)) {
		const { terms, sumCoeffs } = termsByPos[pos2]!;

		for (const { compositeWeight, coeff, power, powerFactor } of terms) {
			const value =
				compositeWeight === undefined
					? 0
					: compositeRating(
							ratings,
							compositeWeight.ratings,
							compositeWeight.weights,
						);
			r += coeff * powerFactor * value ** power;
		}

		r /= sumCoeffs;
	} else {
		throw new Error(`Unknown position: "${pos2}"`);
	}

	return r;
};

// Fudge factor to keep ovr ratings the same as they used to be (back before 2021 ratings rescaling)
// +15 at 68
// +5 at 62
// +0 at 59
// -5 at 52
// -15 at 40
const getFudgeFactor = (r: number) => {
	if (r >= 68) {
		return 15;
	}
	if (r >= 62) {
		return 5 + (r - 62) * (10 / 6);
	}
	if (r >= 59) {
		return (r - 59) * (5 / 3);
	}
	if (r >= 52) {
		return -5 + (r - 52) * (5 / 7);
	}
	if (r >= 40) {
		return -15 + (r - 40) * (10 / 12);
	}
	return -15;
};

export const ovr = (ratings: OvrRatings, pos?: string): number => {
	const pos2 = pos ?? ratings.pos;
	let r = weightedTermsScore(ratings, pos2);

	r *= 100;

	r = clamp(Math.round(r + getFudgeFactor(r)), 0, 100);

	// Feels silly that the highest rated players are kickers and punters
	if (pos === "K" || pos === "P") {
		r = Math.round(r * 0.75);
	}

	// QB should never be KR/PR
	if (ratings.pos === "QB" && (pos === "KR" || pos === "PR")) {
		r = Math.round(r * 0.5);
	}

	return r;
};

export const getCompositeCoefficients = (pos: string): [string, number][] =>
	Object.entries(info[pos as Position] ?? {})
		.filter(([key]) => key !== "constant0")
		.map(([key, [coeff]]) => [key, coeff]);

export const getPositionComposites = (pos: string): string[] =>
	Object.keys(info[pos as Position] ?? {}).filter((key) => key !== "constant0");
