import type { Player } from "../../../common/types/player.ts";
import type { PositionGroup } from "../../../common/executiveTypes.ts";
import { last } from "@fne/kernel";
import { POSITION_GROUP } from "../executive/index.ts";
import { ageFactor, applyIfPositive } from "../executive/index.ts";
import type { TeamTraits } from "../executive/index.ts";

// Prospects are 21 or 22 in football, so 22 is the age with factor 1
const DRAFT_REF_AGE = 22;

export type ProspectInfo = {
	group: PositionGroup | undefined;
	age: number;
};

export const prospectInfoOf = (p: Player, season: number): ProspectInfo => ({
	group: POSITION_GROUP[last(p.ratings).pos],
	age: season - p.born.year,
});

// The weight already carries the draft exponent, so it multiplies the score as it is
export const leanDraftScore = (
	score: number,
	prospect: ProspectInfo,
	team: TeamTraits | undefined,
): number => {
	if (!team) {
		return score;
	}
	const { draftPositionWeight, draftAgeLogStep } = team.knobs;
	const positional = prospect.group ? draftPositionWeight[prospect.group] : 1;
	const byPosition = applyIfPositive(score, positional);
	return applyIfPositive(
		byPosition,
		ageFactor(draftAgeLogStep, prospect.age, DRAFT_REF_AGE),
	);
};
