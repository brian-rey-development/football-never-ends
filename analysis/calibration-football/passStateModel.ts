import {
	PASS_STATE_BUCKETS,
	PASS_STATE_COUNT,
	PASS_STATE_DEFICITS,
} from "@fne/football/sim";
import {
	airLikelihood,
	completionLikelihood,
	interceptionLikelihood,
	yacLikelihood,
	type StateAttempt,
} from "./passStateLikelihoods.ts";

export type StateFit = {
	n: number;
	airShift: number;
	airShiftSe: number;
	airScale: number;
	airLogScaleSe: number;
	completionShift: number;
	completionShiftSe: number;
	interceptionMultiplier: number;
	interceptionLogSe: number;
	yacShift: number;
	yacShiftSe: number;
};

// A pull toward the parent estimate in log-likelihood units per squared shift, so that a cell with few attempts keeps the parent's shift and a cell with many keeps its own
export type Strength = {
	air: number;
	airScale: number;
	completion: number;
	interception: number;
	yac: number;
};

const SEARCH_RANGE = 4;
const GOLDEN = (Math.sqrt(5) - 1) / 2;
const SEARCH_STEPS = 60;
const CURVATURE_STEP = 1e-3;

// The maximum of a function that has one peak on the search range, by golden section
export const maximize = (f: (x: number) => number) => {
	let low = -SEARCH_RANGE;
	let high = SEARCH_RANGE;
	for (let i = 0; i < SEARCH_STEPS; i += 1) {
		const a = high - GOLDEN * (high - low);
		const b = low + GOLDEN * (high - low);
		if (f(a) < f(b)) {
			low = a;
		} else {
			high = b;
		}
	}
	return (low + high) / 2;
};

const standardError = (f: (x: number) => number, at: number) => {
	const h = CURVATURE_STEP;
	const curvature = (f(at + h) - 2 * f(at) + f(at - h)) / (h * h);
	return curvature < 0 ? 1 / Math.sqrt(-curvature) : Infinity;
};

const AIR_ROUNDS = 2;

type Estimate = { value: number; se: number };
type AirEstimate = { shift: Estimate; logScale: Estimate };

export type AirStrength = { shift: number; scale: number };

const penalizedEstimate = (
	logLikelihood: (x: number) => number,
	strength: number,
	parent: number,
): Estimate => {
	const penalized = (x: number) =>
		logLikelihood(x) - (strength / 2) * (x - parent) ** 2;
	const value = maximize(penalized);
	return { value, se: standardError(penalized, value) };
};

// The standard errors of the shift and of the log spread together, from the inverse of the 2 by 2 curvature of the penalized log-likelihood at the estimate, because a shift and a spread of the same quantile table are not independent and the curvature along each alone is the conditional error with the other held fixed, which is smaller
const jointAirErrors = (
	logLikelihood: (shift: number, logScale: number) => number,
	at: { shift: number; logScale: number },
) => {
	const h = CURVATURE_STEP;
	const f = (dx: number, dy: number) =>
		logLikelihood(at.shift + dx * h, at.logScale + dy * h);
	const xx = (f(1, 0) - 2 * f(0, 0) + f(-1, 0)) / (h * h);
	const yy = (f(0, 1) - 2 * f(0, 0) + f(0, -1)) / (h * h);
	const xy = (f(1, 1) - f(1, -1) - f(-1, 1) + f(-1, -1)) / (4 * h * h);
	const determinant = xx * yy - xy * xy;
	if (xx >= 0 || determinant <= 0) {
		return { shift: Infinity, logScale: Infinity };
	}
	return {
		shift: Math.sqrt(-yy / determinant),
		logScale: Math.sqrt(-xx / determinant),
	};
};

const sumLog = (
	attempts: readonly StateAttempt[],
	likelihood: (a: StateAttempt) => number,
) => attempts.reduce((sum, a) => sum + Math.log(likelihood(a)), 0);

const airObjective =
	(
		attempts: readonly StateAttempt[],
		strength: AirStrength,
		parent: AirEstimate,
	) =>
	(shift: number, logScale: number) =>
		sumLog(attempts, (a) => airLikelihood(a, shift, Math.exp(logScale))) -
		(strength.shift / 2) * (shift - parent.shift.value) ** 2 -
		(strength.scale / 2) * (logScale - parent.logScale.value) ** 2;

type AirPoint = { shift: number; logScale: number };

const airRound = (
	objective: (shift: number, logScale: number) => number,
	at: AirPoint,
): AirPoint => {
	const shift = maximize((x) => objective(x, at.logScale));
	return { shift, logScale: maximize((y) => objective(shift, y)) };
};

// The shift and the spread of the air yards quantile, found by moving along one and then the other, because the spread is meant to be measured around the shift of the cell
const estimateAir = (
	attempts: readonly StateAttempt[],
	strength: AirStrength,
	parent: AirEstimate,
): AirEstimate => {
	const objective = airObjective(attempts, strength, parent);
	let at: AirPoint = {
		shift: parent.shift.value,
		logScale: parent.logScale.value,
	};
	for (let round = 0; round < AIR_ROUNDS; round += 1) {
		at = airRound(objective, at);
	}
	const errors = jointAirErrors(objective, at);
	return {
		shift: { value: at.shift, se: errors.shift },
		logScale: { value: at.logScale, se: errors.logScale },
	};
};

const NO_AIR_EFFECT: AirEstimate = {
	shift: { value: 0, se: Infinity },
	logScale: { value: 0, se: Infinity },
};

const NO_EFFECT: Estimate = { value: 0, se: Infinity };

const estimateScalar =
	(
		likelihood: (a: StateAttempt, parameter: number) => number,
		strength: number,
	) =>
	(attempts: readonly StateAttempt[], parent: Estimate): Estimate =>
		penalizedEstimate(
			(x) => sumLog(attempts, (a) => likelihood(a, x)),
			strength,
			parent.value,
		);

const cellOf = (attempts: readonly StateAttempt[], state: number) =>
	attempts.filter((a) => a.state === state);

const gameBucketOf = (state: number) =>
	Math.floor((state - PASS_STATE_BUCKETS) / PASS_STATE_DEFICITS);

const isEndOfGame = (state: number) => state >= PASS_STATE_BUCKETS;

// A cell of the first half is pulled toward no shift. A cell of the end of the game is pulled toward its time bucket over every deficit, which is itself pulled toward no shift. A cell without attempts takes its parent's estimate.
const fitHierarchy = <V>(
	attempts: readonly StateAttempt[],
	estimate: (subset: readonly StateAttempt[], parent: V) => V,
	none: V,
): V[] => {
	const pooled = Array.from({ length: PASS_STATE_BUCKETS }, (_, bucket) => {
		const subset = attempts.filter(
			(a) => isEndOfGame(a.state) && gameBucketOf(a.state) === bucket,
		);
		return subset.length === 0 ? none : estimate(subset, none);
	});
	return Array.from({ length: PASS_STATE_COUNT }, (_, state) => {
		const parent = isEndOfGame(state) ? pooled[gameBucketOf(state)]! : none;
		const subset = cellOf(attempts, state);
		return subset.length === 0 ? parent : estimate(subset, parent);
	});
};

export type ComponentName =
	| "air"
	| "airScale"
	| "completion"
	| "interception"
	| "yac";

const SCALAR_LIKELIHOODS = {
	completion: completionLikelihood,
	interception: interceptionLikelihood,
	yac: yacLikelihood,
};

const fitAir = (attempts: readonly StateAttempt[], strength: Strength) =>
	fitHierarchy(
		attempts,
		(subset, parent: AirEstimate) =>
			estimateAir(
				subset,
				{ shift: strength.air, scale: strength.airScale },
				parent,
			),
		NO_AIR_EFFECT,
	);

const fitScalar = (
	attempts: readonly StateAttempt[],
	name: keyof typeof SCALAR_LIKELIHOODS,
	strength: Strength,
) =>
	fitHierarchy(
		attempts,
		estimateScalar(SCALAR_LIKELIHOODS[name], strength[name]),
		NO_EFFECT,
	);

const fitRow = (
	state: number,
	attempts: readonly StateAttempt[],
	fits: {
		air: AirEstimate[];
		completion: Estimate[];
		interception: Estimate[];
		yac: Estimate[];
	},
): StateFit => ({
	n: cellOf(attempts, state).length,
	airShift: fits.air[state]!.shift.value,
	airShiftSe: fits.air[state]!.shift.se,
	airScale: Math.exp(fits.air[state]!.logScale.value),
	airLogScaleSe: fits.air[state]!.logScale.se,
	completionShift: fits.completion[state]!.value,
	completionShiftSe: fits.completion[state]!.se,
	interceptionMultiplier: Math.exp(fits.interception[state]!.value),
	interceptionLogSe: fits.interception[state]!.se,
	yacShift: fits.yac[state]!.value,
	yacShiftSe: fits.yac[state]!.se,
});

export const fitStates = (
	attempts: readonly StateAttempt[],
	strength: Strength,
): StateFit[] => {
	const fits = {
		air: fitAir(attempts, strength),
		completion: fitScalar(attempts, "completion", strength),
		interception: fitScalar(attempts, "interception", strength),
		yac: fitScalar(attempts, "yac", strength),
	};
	return Array.from({ length: PASS_STATE_COUNT }, (_, state) =>
		fitRow(state, attempts, fits),
	);
};

// Log-likelihood of the attempts in test under the fit on train, for one component, which is what its strength is chosen by
export const heldOutLogLikelihood = (
	name: ComponentName,
	train: readonly StateAttempt[],
	test: readonly StateAttempt[],
	strength: Strength,
) => {
	const fitted = fitStates(train, strength);
	return test.reduce((sum, a) => {
		const cell = fitted[a.state]!;
		const likelihood =
			name === "air" || name === "airScale"
				? airLikelihood(a, cell.airShift, cell.airScale)
				: SCALAR_LIKELIHOODS[name](a, scalarOf(name, cell));
		return sum + Math.log(likelihood);
	}, 0);
};

const scalarOf = (name: keyof typeof SCALAR_LIKELIHOODS, cell: StateFit) => {
	if (name === "completion") {
		return cell.completionShift;
	}
	return name === "yac" ? cell.yacShift : Math.log(cell.interceptionMultiplier);
};
