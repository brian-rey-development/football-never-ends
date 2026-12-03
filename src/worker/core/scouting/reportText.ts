import { snapRange } from "@fne/kernel";
import type { Agreement } from "@fne/football/scouting";
import { GRADE_STEP } from "@fne/football";
import { getDepartment } from "@fne/football/scouting";

export type CompositeNorm = { mean: number; sd: number };

// Everything the text may use. Only estimates and public facts go in, never a true rating, so the text can't reveal more than the scouts know.
export type ReportInput = {
	pid: number;
	reportIndex: number;
	pos: string;
	composites: Record<string, number>;
	norms: Record<string, CompositeNorm>;
	ovr: number;
	ovrRange: readonly [number, number];
	ovrSd: number;
	pot: number;
	potRange: readonly [number, number];

	// How much the scouts of the team's reports agreed on each rating, which is missing for a team with no report
	agreement?: Readonly<Record<string, Agreement>>;
};

export const CONFIDENCE_HIGH_MAX_SD = 1.5;
export const CONFIDENCE_MODERATE_MAX_SD = 3;
export const GROWTH_LARGE = 8;
const GROWTH_SMALL = 3;
const MIN_NORM_SD = 4;

type Slot =
	| "strengths"
	| "concern"
	| "confidence"
	| "growth"
	| "limit"
	| "agreement";
const SLOT_SEEDS: Record<Slot, number> = {
	strengths: 3,
	concern: 5,
	confidence: 7,
	growth: 11,
	limit: 13,
	agreement: 17,
};

const STRENGTHS = [
	(a: string, b: string) =>
		`His ${a} and ${b} grade above the average for his position.`,
	(a: string, b: string) => `The scouts liked his ${a} and ${b} the most.`,
	(a: string, b: string) =>
		`${capitalize(a)} and ${b} are the clearest strengths in his game.`,
	(a: string, b: string) =>
		`Compared with other players at his position, his ${a} and ${b} stand out.`,
];

const CONCERNS = [
	(c: string) =>
		`The main worry is his ${c}, which sits below the average for his position.`,
	(c: string) => `His ${c} needs work.`,
	(c: string) => `The weakest part of his game is ${c}.`,
];

const CONFIDENCE = [
	(label: string, range: string) =>
		`Confidence in this read is ${label}, with his ability between ${range}.`,
	(label: string, range: string) =>
		`Our confidence is ${label}, and we expect his ability to land between ${range}.`,
];

const capitalize = (text: string) =>
	text.charAt(0).toUpperCase() + text.slice(1);

export const humanizeComposite = (key: string) =>
	key.replaceAll(/([A-Z])/g, " $1").toLowerCase();

const pick = <T>(options: T[], input: ReportInput, slot: Slot) => {
	const index =
		(input.pid * 31 + input.reportIndex * 17 + SLOT_SEEDS[slot]) %
		options.length;
	return options[index]!;
};

export const getConfidenceLabel = (ovrSd: number) => {
	if (ovrSd <= CONFIDENCE_HIGH_MAX_SD) {
		return "high";
	}
	return ovrSd <= CONFIDENCE_MODERATE_MAX_SD ? "moderate" : "low";
};

const zScore = (value: number, norm: CompositeNorm) =>
	(value - norm.mean) / Math.max(norm.sd, MIN_NORM_SD);

// Strongest two and weakest one by how far each composite sits from the position's league norm
export const rankComposites = (
	composites: Record<string, number>,
	norms: Record<string, CompositeNorm>,
) => {
	const scored = Object.entries(composites)
		.filter(([key]) => norms[key] !== undefined)
		.map(([key, value]) => ({ key, z: zScore(value, norms[key]!) }));
	scored.sort((a, b) => b.z - a.z || a.key.localeCompare(b.key));
	return scored;
};

const describeStrengthsAndConcern = (input: ReportInput) => {
	const ranked = rankComposites(input.composites, input.norms);
	if (ranked.length < 3) {
		return [];
	}

	const [first, second] = ranked;
	const worst = ranked.at(-1)!;
	const a = humanizeComposite(first!.key);
	const b = humanizeComposite(second!.key);
	return [
		pick(STRENGTHS, input, "strengths")(a, b),
		pick(CONCERNS, input, "concern")(humanizeComposite(worst.key)),
	];
};

// Ranges are quoted rounded to five points, as the rest of the game shows them, so the text never states a rating the scouts can't know that precisely
const rounded = ([lo, hi]: readonly [number, number]) =>
	snapRange({ lo, hi }, GRADE_STEP);

const describeConfidence = (input: ReportInput) => {
	const [low, high] = rounded(input.ovrRange);
	return pick(
		CONFIDENCE,
		input,
		"confidence",
	)(getConfidenceLabel(input.ovrSd), `${low} and ${high}`);
};

const growthTexts = (ceiling: string) => [
	`He projects to keep improving, with potential of ${ceiling}.`,
	`There is real room to grow here, as his potential is ${ceiling}.`,
];

const limitTexts = (ceiling: string) => [
	`He is close to his ceiling, with potential of ${ceiling}.`,
	`We do not expect much more growth, as his potential is ${ceiling}.`,
];

const describeProjection = (input: ReportInput) => {
	const [low, high] = rounded(input.potRange);
	const ceiling = `${low} to ${high}`;
	const growth = input.pot - input.ovr;
	if (growth >= GROWTH_LARGE) {
		return pick(growthTexts(ceiling), input, "growth");
	}
	if (growth >= GROWTH_SMALL) {
		return `He should improve a little, with potential of ${ceiling}.`;
	}
	return pick(limitTexts(ceiling), input, "limit");
};

const AGREEMENT_CLEAR_MAX_SPLIT_SHARE = 0.1;

const countByDepartment = (
	agreement: Readonly<Record<string, Agreement>>,
	label: Agreement,
) => {
	const counts = new Map<string, number>();
	for (const [key, value] of Object.entries(agreement)) {
		if (value === label) {
			const department = getDepartment(key);
			counts.set(department, (counts.get(department) ?? 0) + 1);
		}
	}
	return counts;
};

// The department with the most ratings at the label, which the scouts disagreed about most
const mostDisputed = (counts: Map<string, number>) =>
	[...counts].toSorted(
		(a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
	)[0]?.[0];

const AGREEMENT_CLEAR_TEXTS = [
	"The scouts saw him much the same way on nearly every rating.",
	"There was little disagreement among the scouts about his game.",
];

const agreementSplitTexts = (disputed: string) => [
	`The scouts disagreed most about his ${disputed}, so that part of the read is less firm.`,
	`Opinion was split on his ${disputed}, and the read there should be treated with care.`,
];

const describeAgreement = (input: ReportInput) => {
	if (!input.agreement) {
		return undefined;
	}
	const labels = Object.values(input.agreement);
	const split = labels.filter((label) => label === "Split").length;
	const disputed = mostDisputed(countByDepartment(input.agreement, "Split"));
	const clear =
		disputed === undefined ||
		split / labels.length <= AGREEMENT_CLEAR_MAX_SPLIT_SHARE;
	return pick(
		clear ? AGREEMENT_CLEAR_TEXTS : agreementSplitTexts(disputed),
		input,
		"agreement",
	);
};

export const generateReportText = (input: ReportInput) =>
	[
		...describeStrengthsAndConcern(input),
		describeConfidence(input),
		describeAgreement(input),
		describeProjection(input),
	]
		.filter((sentence) => sentence !== undefined)
		.join(" ");
