import { clamp01, type Rng } from "@fne/kernel";
import { drawCatch } from "./passModel.ts";

export type PassOutcomeInput = {
	airYds: number;
	yardsToGoal: number;
	interceptionProbability: number;
	completionProbability: number;
	receiver: { speed: number; rushing: number };
	yacShift?: number;
};

export type ResolvedPass = {
	interception: boolean;
	complete: boolean;
	airYds: number;
	yac: number;
};

const finiteOr = (x: number, fallback: number) =>
	Number.isFinite(x) ? x : fallback;

export const resolvePass = (
	input: PassOutcomeInput,
	rand: Rng = Math.random,
): ResolvedPass => {
	const pInt = clamp01(finiteOr(input.interceptionProbability, 0));
	const pComplete = clamp01(finiteOr(input.completionProbability, 0));
	if (rand() < pInt) {
		return {
			interception: true,
			complete: false,
			airYds: input.airYds,
			yac: 0,
		};
	}
	const conditional = clamp01(pComplete / (1 - pInt));
	if (rand() >= conditional) {
		return {
			interception: false,
			complete: false,
			airYds: input.airYds,
			yac: 0,
		};
	}
	const caught = drawCatch(
		input.airYds,
		input.yardsToGoal,
		input.receiver,
		rand,
		input.yacShift,
	);
	return { interception: false, complete: true, ...caught };
};
