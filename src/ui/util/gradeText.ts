import { snapRange } from "@fne/kernel";
import { UNKNOWN_RATING_TEXT } from "../../common/ratingRange.ts";
import {
	NOT_EVALUATED,
	rangeLabel,
	GRADE_STEP,
	type Grade,
	type GradeGap,
	type GradeLabel,
	isSettled,
	type RoleSpan,
	type RoleTier,
} from "@fne/football";
import { copy, fill } from "../copy.ts";

// The common module returns keys and numbers because the worker shares it, and this is where they become words

export const gradeText = (label: GradeLabel) =>
	label === NOT_EVALUATED ? copy.scouting.notEvaluated : label;

export const gradeTitle = (label: GradeLabel) => {
	if (label === NOT_EVALUATED) {
		return copy.scouting.notEvaluated;
	}
	const [from = "", to] = label
		.split("–")
		.map((g) => copy.grades.meaning[g as Grade]);
	return to ? fill(copy.grades.meaningSpan, { from, to }) : from;
};

export const rangeOf = (range: readonly [number, number] | undefined) =>
	range ? rangeLabel({ lo: range[0], hi: range[1] }) : UNKNOWN_RATING_TEXT;

export const rangeTitle = (lo: number, hi: number) => {
	const [low, high] = snapRange({ lo, hi }, GRADE_STEP);
	return fill(copy.grades.rangeTip, { low, high });
};

export const gapText = (gap: GradeGap) => fill(copy.grades.gap[gap.key], gap);

export const tierName = (tier: RoleTier) => copy.grades.tier[tier];

export const roleText = ({ likely }: RoleSpan) => tierName(likely);

export const roleTitle = (span: RoleSpan) =>
	isSettled(span)
		? copy.grades.tierTip[span.likely]
		: fill(copy.grades.tierRangeTip, {
				tip: copy.grades.tierTip[span.likely],
				worst: tierName(span.worst),
				best: tierName(span.best),
			});
