import { clamp, truncGaussWith, uniformWith, type Rng } from "@fne/kernel";
import limitRating from "./limitRating.ts";
import helpers from "../../util/helpers.ts";
import type { RatingKey } from "@fne/football";
import { coachingEffect } from "../../../common/budgetLevels.ts";
import type { DevelopmentContext } from "../executive/coach/index.ts";

type RatingFormula = {
	ageModifier: (age: number, rng: Rng) => number;
	changeLimits: (age: number) => [number, number];
};

type AgeStep = readonly [maxAge: number, value: number];

// The value of the first step whose maxAge covers this age, or the fallback for older players
const stepByAge =
	(steps: readonly AgeStep[], fallback: number) => (age: number) => {
		for (const [maxAge, value] of steps) {
			if (age <= maxAge) {
				return value;
			}
		}
		return fallback;
	};

// Reverse most of the age-related decline in calcBaseChange
const powerFormula: RatingFormula = {
	ageModifier: stepByAge(
		[
			[27, 0],
			[29, 0.5],
			[31, 1.5],
		],
		2,
	),
	changeLimits: () => [-3, 6],
};
const iqFormula: RatingFormula = {
	ageModifier: stepByAge(
		[
			[21, 3],
			[23, 2],
			[27, 0],
			[29, 0.5],
			[31, 1.5],
		],
		2,
	),
	changeLimits: (age) => {
		if (age >= 24) {
			return [-3, 9];
		}

		// For 19: [-3, 32]
		// For 23: [-3, 12]
		return [-3, 7 + 5 * (24 - age)];
	},
};
const ratingsFormulas: Record<Exclude<RatingKey, "hgt">, RatingFormula> = {
	stre: {
		ageModifier: () => 0,
		changeLimits: () => [-Infinity, Infinity],
	},
	spd: {
		ageModifier: stepByAge(
			[
				[27, 0],
				[30, -2],
			],
			-4,
		),
		changeLimits: () => [-12, 2],
	},
	endu: {
		ageModifier: (age: number, rng: Rng) => {
			if (age <= 23) {
				return uniformWith(rng, 0, 9);
			}
			return age <= 30 ? 0 : -4;
		},
		changeLimits: () => [-11, 19],
	},
	thv: iqFormula,
	thp: powerFormula,
	tha: powerFormula,
	bsc: {
		ageModifier: () => 0,
		changeLimits: () => [-Infinity, Infinity],
	},
	elu: iqFormula,
	rtr: iqFormula,
	hnd: iqFormula,
	rbk: iqFormula,
	pbk: iqFormula,
	pcv: iqFormula,
	tck: iqFormula,
	prs: iqFormula,
	rns: iqFormula,
	kpw: powerFormula,
	kac: iqFormula,
	ppw: powerFormula,
	pac: iqFormula,
};

// Cached for performance, since developSeason is called a lot in monteCarloPot
const ratingsFormulasEntries = helpers.entries(ratingsFormulas);

const baseChangeByAge = stepByAge(
	[
		[21, 2],
		[25, 1],
		[27, 0],
		[29, -1],
		[31, -2],
		[34, -3],
	],
	-4,
);

const baseChangeNoise = (age: number, rng: Rng) => {
	if (age <= 23) {
		return truncGaussWith(rng, 0, 5, -4, 15);
	}
	if (age <= 25) {
		return truncGaussWith(rng, 0, 5, -4, 7);
	}
	return truncGaussWith(rng, 0, 3, -2, 3);
};

const calcBaseChange = (
	age: number,
	coachingLevel: number,
	effectBonus: number,
	rng: Rng,
): number => {
	const val = baseChangeByAge(age) + baseChangeNoise(age, rng);
	return (
		val *
		(1 + (val > 0 ? 1 : -1) * (coachingEffect(coachingLevel) + effectBonus))
	);
};

const growHeight = (
	ratings: Record<RatingKey, number>,
	age: number,
	rng: Rng,
) => {
	// In young players, height can sometimes increase
	if (age > 21) {
		return;
	}

	const heightRand = rng();

	if (heightRand > 0.99 && age <= 20 && ratings.hgt <= 99) {
		ratings.hgt += 1;
	}

	if (heightRand > 0.999 && ratings.hgt <= 99) {
		ratings.hgt += 1;
	}
};

type DevelopStep = {
	age: number;
	baseChange: number;
	focus: DevelopmentContext | undefined;
};

// Players who are bad at something should stay bad
const capUpperLimit = (
	value: number,
	[lower, upper]: [number, number],
	rng: Rng,
): [number, number] => {
	if (value < 40 && rng() < 0.9) {
		return [lower, Math.min(upper, Math.floor(value / 10))];
	}
	return [lower, upper];
};

const developRating = (
	ratings: Record<RatingKey, number>,
	key: RatingKey,
	formula: RatingFormula,
	step: DevelopStep,
	rng: Rng,
) => {
	const { age, baseChange, focus } = step;
	const ageModifier = formula.ageModifier(age, rng);
	const limits = capUpperLimit(ratings[key], formula.changeLimits(age), rng);

	let change = (baseChange + ageModifier) * uniformWith(rng, 0.4, 1.4);
	if (focus && change > 0) {
		change *= focus.focusKeys.has(key) ? focus.focusGain : focus.otherGain;
	}

	ratings[key] = limitRating(
		ratings[key] + clamp(change, limits[0], limits[1]),
	);
};

export const developSeason = (
	ratings: Record<RatingKey, number>,
	age: number,
	coachingLevel: number,
	context?: DevelopmentContext,
	rng: Rng = Math.random,
) => {
	growHeight(ratings, age, rng);
	const effectBonus = context?.effectBonus ?? 0;
	const baseChange = calcBaseChange(age, coachingLevel, effectBonus, rng);
	const focus = context?.focusKeys.size ? context : undefined;

	for (const [key, formula] of ratingsFormulasEntries) {
		developRating(ratings, key, formula, { age, baseChange, focus }, rng);
	}
};
