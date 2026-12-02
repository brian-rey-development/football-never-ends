import { mean, roundTo } from "@fne/kernel";
export type Candidate = {
	pid: number;
	pos: string;
	ovr: number;
	share: number;
	adjusted: number;
};

// Below this part of his team's work at his position a season says too little about a player to be judged
export const MIN_SHARE = 0.1;
// A line fitted on fewer players than this would follow the players and not the position
export const MIN_QUALIFIED = 10;
const FIT_PARAMETERS = 2;
const DECIMAL_PLACES = 2;

const fitLine = (xs: number[], ys: number[]) => {
	const [mx, my] = [mean(xs) ?? Number.NaN, mean(ys) ?? Number.NaN];
	const sxx = xs.reduce((sum, x) => sum + (x - mx) ** 2, 0);
	const sxy = xs.reduce((sum, x, i) => sum + (x - mx) * (ys[i]! - my), 0);
	const slope = sxx === 0 ? 0 : sxy / sxx;
	return (x: number) => my + slope * (x - mx);
};

const standardized = (group: Candidate[]) => {
	const predict = fitLine(
		group.map((c) => c.ovr),
		group.map((c) => c.adjusted),
	);
	const residuals = group.map((c) => c.adjusted - predict(c.ovr));
	const squares = residuals.reduce((sum, r) => sum + r * r, 0);
	const sd = Math.sqrt(squares / (group.length - FIT_PARAMETERS));
	return residuals.map((r) => (sd === 0 ? 0 : r / sd));
};

const byPosition = (candidates: Candidate[]) => {
	const groups = new Map<string, Candidate[]>();
	for (const c of candidates) {
		const group = groups.get(c.pos);
		if (group) {
			group.push(c);
		} else {
			groups.set(c.pos, [c]);
		}
	}
	return groups;
};

// How far each season of the close is above or below what players of his overall produce at his position, in standard deviations. A season that cannot be judged is 0.
export const surprises = (candidates: Candidate[]) => {
	const result = new Map(candidates.map((c) => [c.pid, 0]));
	for (const group of byPosition(candidates).values()) {
		const judged = group.filter((c) => c.share >= MIN_SHARE);
		if (judged.length < MIN_QUALIFIED) {
			continue;
		}
		const scores = standardized(judged);
		judged.forEach((c, i) =>
			result.set(c.pid, roundTo(scores[i]!, DECIMAL_PLACES)),
		);
	}
	return result;
};
