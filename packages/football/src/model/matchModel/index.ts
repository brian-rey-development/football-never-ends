import { clamp } from "@fne/kernel";
import { lookupExpectedPoints, type EpModel } from "./epTable.ts";
import {
	EXPECTED_POINTS,
	EXPECTED_POINTS_END_OF_HALF,
	WIN_COEFFICIENTS,
} from "../../generated/matchModel.ts";
import type { SnapSituation, WinInput } from "./types.ts";
import { halfSecondsLeft, winFeatures } from "./winFeatures.ts";

const MIN_WIN_PROBABILITY = 0.001;
const MAX_WIN_PROBABILITY = 0.999;

const EP_MODEL: EpModel = {
	surface: EXPECTED_POINTS,
	endOfHalf: EXPECTED_POINTS_END_OF_HALF,
};

// Without halfSecondsLeft the clock is ignored
export const expectedPoints = (s: SnapSituation): number =>
	lookupExpectedPoints(EP_MODEL, s);

export const winProbability = (w: WinInput): number => {
	const features = winFeatures({
		scoreDiff: w.scoreDiff,
		secondsLeft: w.secondsLeft,
		ep: expectedPoints({
			halfSecondsLeft: halfSecondsLeft(w.secondsLeft),
			...w.situation,
		}),
		timeoutsOffense: w.timeoutsOffense,
		timeoutsDefense: w.timeoutsDefense,
		spread: w.spread,
	});
	const logOdds = features.reduce(
		(sum, x, i) => sum + x * WIN_COEFFICIENTS[i]!,
		0,
	);
	return clamp(
		1 / (1 + Math.exp(-logOdds)),
		MIN_WIN_PROBABILITY,
		MAX_WIN_PROBABILITY,
	);
};
