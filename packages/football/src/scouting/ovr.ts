import type { PlayerRatings } from "../types.ts";
import { potPrior } from "../players/potEstimator.ts";
import { getPositionComposites, ovr as ovrFunction } from "../players/ovr.ts";
import { SCOUTING_CONSTANTS } from "./constants.ts";
import { COMPOSITE_WEIGHTS } from "../constants.ts";
import { getDepartment } from "./departments.ts";
import { getPriorAge } from "./priorAge.ts";
import { asRecord, boundRating, MAX_RATING, MIN_RATING } from "./ratings.ts";
import type { PotErrors } from "./pot.ts";
import type { ScoutingPlayer } from "./types.ts";

type Probe = {
	low: number;
	high: number;
	ovrLow: number;
	ovrHigh: number;
	current: number;
};

// Where a probe reached the end of the scale of ovr, which cuts it off there, the slope is read from the side that did not, so a goalie whose ovr is 2 does not look as if his ovr barely moves with his rating because one probe landed on 0
const getOneSidedSlope = (
	scratch: PlayerRatings,
	{ low, high, ovrLow, ovrHigh, current }: Probe,
) => {
	const center = ovrFunction(scratch, scratch.pos);
	if (ovrLow <= MIN_RATING && ovrHigh < MAX_RATING && high > current) {
		return (ovrHigh - center) / (high - current);
	}
	if (ovrHigh >= MAX_RATING && ovrLow > MIN_RATING && current > low) {
		return (center - ovrLow) / (current - low);
	}
	return (ovrHigh - ovrLow) / (high - low);
};

// How much ovr moves per rating point around the estimate. A central difference, so a rating near a bound is probed on the side it can move to and never reads zero just because ovr is capped on one side. The probes change one rating of a private copy and put it back, because a copy of the whole row per probe costs more than the ovr formula.
export const getSensitivity = (
	scratch: PlayerRatings,
	key: string,
	step: number,
) => {
	const ratings = asRecord(scratch);
	const current = ratings[key]!;
	const low = Math.max(MIN_RATING, current - step);
	const high = Math.min(MAX_RATING, current + step);
	if (high === low) {
		return 0;
	}

	ratings[key] = high;
	const ovrHigh = ovrFunction(scratch, scratch.pos);
	ratings[key] = low;
	const ovrLow = ovrFunction(scratch, scratch.pos);
	ratings[key] = current;
	if (ovrLow > MIN_RATING && ovrHigh < MAX_RATING) {
		return (ovrHigh - ovrLow) / (high - low);
	}
	return getOneSidedSlope(scratch, { low, high, ovrLow, ovrHigh, current });
};

// The two parts of the noise of an ovr and how much ovr moves per rating point, for each rating that has error
export type OvrNoise = {
	noiseSds: Record<string, number>;
	leanLoads: Record<string, number>;
	slopes: Record<string, number>;

	// What the noise of the ratings makes of the variance of ovr, which is worked out once because the error of the potential and the sd of ovr both start from it
	variance: number;
};

const dependencies = new Map<string, ReadonlySet<string> | undefined>();

// The ratings that the ovr of a position is made of, for the sports where ovr is a weighted sum of composites of ratings. Undefined where that is not known, and then every rating is taken to matter.
export const getOvrDependencies = (pos: string) => {
	if (dependencies.has(pos)) {
		return dependencies.get(pos);
	}
	const composites = getPositionComposites(pos) ?? [];
	const weights = composites.flatMap((composite) =>
		Object.hasOwn(COMPOSITE_WEIGHTS, composite)
			? [COMPOSITE_WEIGHTS[composite]!]
			: [],
	);
	const known = composites.length > 0 && weights.length === composites.length;
	const found = known
		? new Set(
				weights.flatMap((weight) =>
					weight.ratings.filter((rating) => typeof rating === "string"),
				),
			)
		: undefined;
	dependencies.set(pos, found);
	return found;
};

// A rating that the ovr of the position is not made of can't move it, so the probes of a central difference are the same number and the slope is exactly 0, whatever the scale cuts off. That holds while ovr is a number, because a rating that is not one makes every probe not one, and while the rating is on the scale, because off it the width of the difference is not positive and the zero would have a sign.
const getProbedRatings = (scratch: PlayerRatings) => {
	const found = getOvrDependencies(scratch.pos);
	return found && Number.isFinite(ovrFunction(scratch, scratch.pos))
		? found
		: undefined;
};

const isOnScale = (rating: number) =>
	rating >= MIN_RATING && rating <= MAX_RATING;

// How much ovr moves per rating point at the estimate, for each rating that has error
export const getSlopes = (
	estimated: PlayerRatings,
	noiseSds: Record<string, number>,
) => {
	const scratch = { ...estimated };
	const probed = getProbedRatings(scratch);
	const slopes: Record<string, number> = {};
	for (const key in noiseSds) {
		if (noiseSds[key] === 0) {
			continue;
		}
		const unmoved =
			probed && !probed.has(key) && isOnScale(asRecord(scratch)[key]!);
		slopes[key] = unmoved
			? 0
			: getSensitivity(scratch, key, SCOUTING_CONSTANTS.SENSITIVITY_STEP);
	}
	return slopes;
};

// The variance of ovr that the noise of the ratings makes, which is independent from rating to rating. It is first-order error propagation, how much ovr moves per rating point times each rating's sd, and the slope is taken over a wide step so it already averages over where ovr bends. A second-order term (the curvature of ovr and its mean shift) moved the sd of position ovr by under 1% in football, so it is not modelled.
export const getOvrNoiseVariance = (
	slopes: Record<string, number>,
	noiseSds: Record<string, number>,
) => {
	let total = 0;
	for (const key in slopes) {
		total += (slopes[key]! * noiseSds[key]!) ** 2;
	}
	return total;
};

// The sd of ovr, which adds the lean of the departments to the noise. A department's lean is not independent from rating to rating, so the ratings of a department add their loads before they are squared. Coverage of one fixed rating level can still miss the declared figure by a few points where the slope changes (kickers at ratings of 50, for example), and it averages out over the levels coverage.sim.test.ts measures.
export const getOvrSd = ({ slopes, leanLoads, variance: noise }: OvrNoise) => {
	const departmentLoads = new Map<string, number>();
	for (const key in slopes) {
		const department = getDepartment(key);
		departmentLoads.set(
			department,
			(departmentLoads.get(department) ?? 0) + slopes[key]! * leanLoads[key]!,
		);
	}
	let variance = noise;
	for (const load of departmentLoads.values()) {
		variance += (load * SCOUTING_CONSTANTS.BIAS_SD) ** 2;
	}
	return Math.sqrt(variance);
};

export const getRange = (center: number, sd: number): [number, number] => {
	const half = SCOUTING_CONSTANTS.Z_90 * sd;
	return [boundRating(center - half), boundRating(center + half)];
};

export const estimateOvrs = (
	row: PlayerRatings,
	estimated: PlayerRatings,
	shift: number,
) => {
	if (!row.ovrs) {
		return undefined;
	}

	const ovrs: Record<string, number> = {};
	for (const pos of Object.keys(row.ovrs)) {
		ovrs[pos] = boundRating(ovrFunction(estimated, pos) + shift);
	}
	return ovrs;
};

export const estimatePots = (
	row: PlayerRatings,
	ovrs: Record<string, number>,
	potErrors: PotErrors,
	shift: number,
) => {
	const pots: Record<string, number> = {};
	for (const pos in ovrs) {
		const truth = row.pots?.[pos] ?? row.ovrs![pos]!;
		pots[pos] = boundRating(
			Math.max(ovrs[pos]!, truth + potErrors.at(pos) + shift),
		);
	}
	return pots;
};

// What the team assumes about a player's potential when it has not seen it, from the league average for his ovr, age and position
export const getPotPrior = (
	p: Pick<ScoutingPlayer, "born" | "draft">,
	row: PlayerRatings,
	ovr: number,
	currentSeason: number,
) =>
	boundRating(
		Math.max(ovr, potPrior(ovr, getPriorAge(p, row, currentSeason), row.pos)),
	);
