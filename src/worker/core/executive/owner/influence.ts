import { clamp01 } from "@fne/kernel";
import type {
	CoachExecutive,
	CoachScheme,
	ExecutiveTraits,
	OwnerTraits,
	PositionGroup,
} from "../../../../common/executiveTypes.ts";
import { ATTRIBUTE_CENTER } from "../kernel/attributes/engine.ts";
import { SCHEME_DEMAND } from "../kernel/coachSpec.ts";
import {
	DRAFT_POSITION_EXPONENT,
	FA_POSITION_EXPONENT,
	type ExecutiveKnobs,
} from "../kernel/traits.ts";
import { weightOf } from "./traitScale.ts";

// An owner at full involvement and full ambition would move winNow by half the trait's range, about three of the league's standard deviations. Owners rarely sit that far out, so the pull stays a nudge, and the GM remains the one who decides.
export const OWNER_PULL = 0.5;

const POSITION_GROUPS: readonly PositionGroup[] = [
	"QB",
	"OL",
	"DL",
	"LB",
	"DB",
	"SKILL",
	"ST",
];

const pulled = (value: number, owner: OwnerTraits, lean: number) =>
	clamp01(
		value +
			OWNER_PULL * weightOf(owner.involvement) * (lean - ATTRIBUTE_CENTER),
	);

// An ambitious owner wants wins now and a frugal one wants the cap held back, each in proportion to how much he overrides the people he hired
export const withOwnerPull = (
	traits: ExecutiveTraits,
	owner: OwnerTraits,
): ExecutiveTraits => {
	if (
		owner.ambition === ATTRIBUTE_CENTER &&
		owner.frugality === ATTRIBUTE_CENTER
	) {
		return traits;
	}
	return {
		...traits,
		winNow: pulled(traits.winNow, owner, owner.ambition),
		capDiscipline: pulled(traits.capDiscipline, owner, owner.frugality),
	};
};

// What a head coach's two schemes ask of each position group, raised to how much the GM trusts him. A GM with a rapport of 0.5 gives the coach his players at face value, one he trusts more gives more and one he does not trust gives less.
export const schemeFactors = (
	scheme: CoachScheme | undefined,
	rapport: number,
): Record<PositionGroup, number> | undefined => {
	if (scheme === undefined) {
		return undefined;
	}
	const exponent = weightOf(rapport);
	const offense = SCHEME_DEMAND[scheme.offense];
	const defense = SCHEME_DEMAND[scheme.defense];
	const factors = {} as Record<PositionGroup, number>;
	for (const group of POSITION_GROUPS) {
		factors[group] =
			((offense[group] ?? 1) * (defense[group] ?? 1)) ** exponent;
	}
	return factors;
};

// The relationship a head coach has with the GM above him, 0.5 until a season has moved it
export const rapportOf = (coach: CoachExecutive | undefined) =>
	coach?.tenures.find((tenure) => tenure.end === undefined)?.rapport ??
	ATTRIBUTE_CENTER;

const perGroup = (pick: (group: PositionGroup) => number) => {
	const result = {} as Record<PositionGroup, number>;
	for (const group of POSITION_GROUPS) {
		result[group] = pick(group);
	}
	return result;
};

// The draft and free agency weights are powers of the positional lean, so they are derived again after the coach's demand is in it
export const withSchemeDemand = (
	knobs: ExecutiveKnobs,
	factors: Record<PositionGroup, number> | undefined,
): ExecutiveKnobs => {
	if (factors === undefined) {
		return knobs;
	}
	const positionalMultiplier = perGroup(
		(group) => knobs.positionalMultiplier[group] * factors[group],
	);
	return {
		...knobs,
		positionalMultiplier,
		draftPositionWeight: perGroup(
			(group) => positionalMultiplier[group] ** DRAFT_POSITION_EXPONENT,
		),
		faPositionWeight: perGroup(
			(group) => positionalMultiplier[group] ** FA_POSITION_EXPONENT,
		),
	};
};
