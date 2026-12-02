import { SCOUTING_CONSTANTS } from "./constants.ts";
import { createNamedUniform } from "./noise.ts";
import type { Agreement, PlayerKey } from "./types.ts";

const { AGREEMENT_FLOOR, REPORT_QUALITY_SCALE, CONSISTENT_SHARE, MIXED_SHARE } =
	SCOUTING_CONSTANTS;

const BISECTION_STEPS = 60;
const SEARCH_MAX_PER_REPORT = 40;

// The sample variance of the readings of a report's scouts for one rating, as a multiple of the variance a scout has on his own. For three readings it is a chi square with two degrees of freedom over two, which is exponential with mean 1, so one uniform draw gives it exactly and the readings need not be drawn. The draw is from a stream of its own, keyed by the league, player, team, report and rating and nothing else, so it can't follow the shared error or the truth, and the same report always shows the same spread.
export const createSpreadSource = (
	seed: number,
	playerKey: PlayerKey,
	tid: number,
	reportIndex: number,
) => {
	const uniform = createNamedUniform(
		`agree:${seed}:${playerKey}:${tid}:${reportIndex}:`,
	);
	return (ratingKey: string) => -Math.log(uniform(ratingKey));
};

export const getSpread = (
	seed: number,
	playerKey: PlayerKey,
	tid: number,
	reportIndex: number,
	ratingKey: string,
) => createSpreadSource(seed, playerKey, tid, reportIndex)(ratingKey);

// What a report's precision is multiplied by, given how its scouts spread
export const getReportQuality = (spread: number) =>
	REPORT_QUALITY_SCALE / (spread + AGREEMENT_FLOOR);

// The chance that the mean of `reports` spreads is at most x, when each is a chi square with two degrees of freedom over its degrees of freedom. With two degrees of freedom each spread is exponential, and the sum of that many is an Erlang variable.
const erlangCdf = (x: number, shape: number) => {
	let term = 1;
	let sum = 1;
	for (let i = 1; i < shape; i++) {
		term *= x / i;
		sum += term;
	}
	return 1 - Math.exp(-x) * sum;
};

const getQuantile = (shape: number, share: number) => {
	let low = 0;
	let high = SEARCH_MAX_PER_REPORT * shape;
	for (let step = 0; step < BISECTION_STEPS; step++) {
		const mid = (low + high) / 2;
		if (erlangCdf(mid, shape) < share) {
			low = mid;
		} else {
			high = mid;
		}
	}
	return (low + high) / 2 / shape;
};

const thresholds = new Map<number, readonly [number, number]>();

// The spread under which readings are Consistent and the spread under which they are Mixed, for a team with this many reports on the player
export const getAgreementThresholds = (reports: number) => {
	let found = thresholds.get(reports);
	if (!found) {
		found = [
			getQuantile(reports, CONSISTENT_SHARE),
			getQuantile(reports, MIXED_SHARE),
		] as const;
		thresholds.set(reports, found);
	}
	return found;
};

// How much the scouts agreed on a rating, from the mean spread of the reports on it
export const getAgreement = (
	meanSpread: number,
	reports: number,
): Agreement => {
	const [consistent, mixed] = getAgreementThresholds(reports);
	if (meanSpread < consistent) {
		return "Consistent";
	}
	return meanSpread < mixed ? "Mixed" : "Split";
};
