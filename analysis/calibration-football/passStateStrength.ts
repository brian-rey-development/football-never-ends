import {
	heldOutLogLikelihood,
	type ComponentName,
	type Strength,
} from "./passStateModel.ts";
import type { StateAttempt } from "./passStateLikelihoods.ts";

const CANDIDATE_STRENGTHS = [0, 1, 3, 10, 30, 100, 300, 1000, 3000];
const NO_EFFECT_STRENGTH = 1e9;
const SCORE_DECIMALS = 1;

export const NO_STRENGTH: Strength = {
	air: NO_EFFECT_STRENGTH,
	airScale: NO_EFFECT_STRENGTH,
	completion: NO_EFFECT_STRENGTH,
	interception: NO_EFFECT_STRENGTH,
	yac: NO_EFFECT_STRENGTH,
};

export const crossValidated = (
	name: ComponentName,
	attempts: readonly StateAttempt[],
	strength: Strength,
) =>
	[...new Set(attempts.map((a) => a.season))].reduce(
		(total, held) =>
			total +
			heldOutLogLikelihood(
				name,
				attempts.filter((a) => a.season !== held),
				attempts.filter((a) => a.season === held),
				strength,
			),
		0,
	);

type Choice = { value: number; lines: string[] };

// The strength of one component is chosen with the strengths chosen before it in place and the later ones off
const chooseStrength = (
	name: ComponentName,
	attempts: readonly StateAttempt[],
	chosen: Strength,
): Choice => {
	const withValue = (value: number): Strength => ({
		...chosen,
		[name]: value,
	});
	const scored = CANDIDATE_STRENGTHS.map((value) => ({
		value,
		score: crossValidated(name, attempts, withValue(value)),
	}));
	const best = scored.reduce((a, b) => (b.score > a.score ? b : a));
	const none = crossValidated(name, attempts, withValue(NO_EFFECT_STRENGTH));
	const lines = [
		...scored.map(
			({ value, score }) =>
				`// ${name} strength ${value}: ${score.toFixed(SCORE_DECIMALS)}${value === best.value ? " (chosen)" : ""}`,
		),
		`// ${name} with no state effect at all: ${none.toFixed(SCORE_DECIMALS)}`,
	];
	return { value: best.value, lines };
};

const ORDER = ["air", "airScale", "completion", "interception", "yac"] as const;

export const chooseAll = (attempts: readonly StateAttempt[]) => {
	let strength = NO_STRENGTH;
	const lines: string[] = [];
	for (const name of ORDER) {
		const choice = chooseStrength(name, attempts, strength);
		strength = { ...strength, [name]: choice.value };
		lines.push(...choice.lines);
	}
	return { strength, lines };
};
