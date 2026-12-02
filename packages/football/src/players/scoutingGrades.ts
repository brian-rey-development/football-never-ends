import { snapRange, type Range } from "@fne/kernel";

// How a front office would state an estimate. The engine's ratings stay hidden: scouting values are shown as ranges rounded to five points, as grades against the position's average starter, or as a projection tier, never as a single number

export const GRADE_STEP = 5;

const NOT_EVALUATED_WIDTH = 40;

export type Grade = "A" | "B" | "C" | "D" | "F";

export const NOT_EVALUATED = "notEvaluated";

export type GradeLabel = Grade | `${Grade}–${Grade}` | typeof NOT_EVALUATED;

// The 90% interval spans 1.645 standard deviations each way and the likely middle half spans 0.674, so a grade reads the narrower interval and only splits when the scouts genuinely cannot place the player
const LIKELY_SHARE = 0.674 / 1.645;

// Gap to the average starter, in rating points, where each grade begins
const GRADE_FLOORS: [number, Grade][] = [
	[15, "A"],
	[5, "B"],
	[-5, "C"],
	[-15, "D"],
];

// Seven personnel grades, best first, the words a front office uses for a player's level at his position. The scale is ordinal: it never shows the rating behind it
export const ROLE_TIERS = [
	"elite",
	"highEnd",
	"solid",
	"marginal",
	"qualityReserve",
	"reserve",
	"fringe",
] as const;

export type RoleTier = (typeof ROLE_TIERS)[number];

// Gap to the league's average starter where each tier begins, measured on a new league: starters run from -10 at the 5th percentile to +16 at the 95th, first backups center on -9 and deeper reserves on -15
const ROLE_FLOORS: [number, RoleTier][] = [
	[11, "elite"],
	[4, "highEnd"],
	[-3, "solid"],
	[-7, "marginal"],
	[-12, "qualityReserve"],
	[-19, "reserve"],
];

// One for fringe up to seven for elite, the number of filled steps on a tier scale
export const tierLevel = (tier: RoleTier) =>
	ROLE_TIERS.length - ROLE_TIERS.indexOf(tier);

export const rangeLabel = (e: Pick<Range, "lo" | "hi">) => {
	const [low, high] = snapRange(e, GRADE_STEP);
	return `${low}–${high}`;
};

export const isEvaluated = (e: Pick<Range, "lo" | "hi">) =>
	e.hi - e.lo < NOT_EVALUATED_WIDTH;

const gradeAt = (gap: number): Grade =>
	GRADE_FLOORS.find(([floor]) => gap >= floor)?.[1] ?? "F";

export type GapKey = "above" | "below" | "within" | "aboveRange" | "belowRange";

// The gap a grade covers, as a stable key plus the numbers the UI words it with
export type GradeGap = { key: GapKey; from: number; to: number };

const describeGap = (floor?: number, ceiling?: number): GradeGap => {
	if (ceiling === undefined) {
		return { key: "above", from: floor ?? 0, to: 0 };
	}
	if (floor === undefined) {
		return { key: "below", from: -ceiling, to: 0 };
	}
	if (floor < 0 && ceiling > 0) {
		return { key: "within", from: 0, to: ceiling };
	}
	return floor >= 0
		? { key: "aboveRange", from: floor, to: ceiling }
		: { key: "belowRange", from: -ceiling, to: -floor };
};

// Each grade with the gap to the average starter it covers, best first, derived from GRADE_FLOORS so the legend can't drift from the grading
export const GRADE_BANDS = (["A", "B", "C", "D", "F"] as const).map(
	(grade, i) => ({
		grade,
		gap: describeGap(GRADE_FLOORS[i]?.[0], GRADE_FLOORS[i - 1]?.[0]),
	}),
);

export const gradeOf = (e: Range, reference: number): Grade =>
	gradeAt(e.est - reference);

// One letter when the likely interval sits inside a grade, two when it straddles a boundary, as in "a B to C player"
// Every row of a depth chart is graded against one bar, the league's average starter at the position, so its letters rank players the same way their ranges do
export const starterReference = (
	slotOvrs: readonly (number | undefined)[],
	starters: number,
) => {
	const known = slotOvrs
		.slice(0, Math.max(starters, 1))
		.filter((ovr): ovr is number => ovr !== undefined);
	return known.length > 0
		? Math.round(known.reduce((sum, ovr) => sum + ovr, 0) / known.length)
		: undefined;
};

export const gradeLabel = (e: Range, reference: number): GradeLabel => {
	if (!isEvaluated(e)) {
		return NOT_EVALUATED;
	}
	const half = ((e.hi - e.lo) / 2) * LIKELY_SHARE;
	const best = gradeAt(e.est + half - reference);
	const worst = gradeAt(e.est - half - reference);
	return best === worst ? best : `${best}–${worst}`;
};

const roleAt = (gap: number): RoleTier =>
	ROLE_FLOORS.find(([floor]) => gap >= floor)?.[1] ?? "fringe";

// The most likely tier, read from the scouts' estimate, and the tiers at the two ends of their range, so a screen names one tier and shows the doubt only on demand
export type RoleSpan = { likely: RoleTier; best: RoleTier; worst: RoleTier };

export const roleSpan = (e: Range, starterOvr: number): RoleSpan | undefined =>
	isEvaluated(e)
		? {
				likely: roleAt(e.est - starterOvr),
				best: roleAt(e.hi - starterOvr),
				worst: roleAt(e.lo - starterOvr),
			}
		: undefined;

export const isSettled = ({ best, worst }: RoleSpan) => best === worst;

// Ordered by the likely tier, then by the best end of the range, so a prospect the scouts might see as elite ranks ahead of a sure peer
export const roleOrder = ({ likely, best }: RoleSpan) =>
	tierLevel(likely) * ROLE_TIERS.length + tierLevel(best);
