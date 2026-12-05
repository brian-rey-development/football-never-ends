import type { Judgement } from "./rate.ts";

const ID_WIDTH = 46;
const DECIMALS = { pct: 2, yds: 2, pts: 2, count: 3 } as const;

const number = (value: number | null, judgement: Judgement) =>
	value === null ? "none" : value.toFixed(DECIMALS[judgement.rate.unit]);

export const verdictLine = (judgement: Judgement) => {
	const { rate, observed, tolerance, pass } = judgement;
	return [
		pass ? "PASS" : "FAIL",
		rate.id.padEnd(ID_WIDTH),
		`target ${number(rate.target, judgement).padStart(8)}`,
		`observed ${number(observed, judgement).padStart(8)}`,
		`tolerance ${number(tolerance, judgement).padStart(6)}`,
		rate.unit,
	].join("  ");
};

export const failures = (judgements: readonly Judgement[]) =>
	judgements.filter((j) => !j.pass);

export const exitCodeFor = (judgements: readonly Judgement[]) =>
	failures(judgements).length === 0 ? 0 : 1;

export const summaryLine = (judgements: readonly Judgement[]) => {
	const failed = failures(judgements).length;
	return `${judgements.length - failed} of ${judgements.length} rates pass, ${failed} fail`;
};

export const renderVerdicts = (judgements: readonly Judgement[]) =>
	[...judgements.map(verdictLine), "", summaryLine(judgements)].join("\n");
