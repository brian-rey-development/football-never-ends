import type {
	ExecutiveArchetype,
	ExecutiveTraits,
	PositionGroup,
} from "../../../../common/executiveTypes.ts";
import { ARCHETYPE_MEANS } from "./archetypes.ts";
import { centerAttributes, drawAttributes } from "./attributes/engine.ts";

const TRAIT_SPREAD = 0.15;

const CENTER = 0.5;
const POSITION_GROUPS: PositionGroup[] = [
	"QB",
	"OL",
	"DL",
	"LB",
	"DB",
	"SKILL",
	"ST",
];
type ScalarKey =
	| "winNow"
	| "pickValue"
	| "riskTolerance"
	| "capDiscipline"
	| "activity"
	| "endowment"
	| "candor";

const THRESHOLD_BASE = 20;
const THRESHOLD_SLOPE = -16;
const STRATEGY_WEIGHT_MAX = 1.5;
const PICK_VALUE_MAX = 1.25;
const RISK_BASE = 0.25;
const RISK_SLOPE = 0.3;
export const POSITIONAL_MAX = 1.1;
const CONTRACTS_SLOPE = 0.6;
const ENDOWMENT_MIN = 0.94;
export const ENDOWMENT_MAX = 1.08;
export const ACTIVITY_SHARPNESS = 3;
export const DRAFT_POSITION_EXPONENT = 14;
export const DRAFT_AGE_LOG_STEP = 1.6;
export const FA_POSITION_EXPONENT = 9;
export const FA_AGE_LOG_STEP = 0.1;
export const FA_PRICE_EXPONENT_MAX = 0.25;
export const CAP_RESERVE_MAX = 0.025;
export const RISK_YEARS = 1;
export const CAP_YEARS = 0.5;
export const DROP_LOYALTY_EXPONENT = 3;
export const RESIGN_LOYALTY_EXPONENT = 2;

const positionalOf = (value: number): Record<PositionGroup, number> => ({
	QB: value,
	OL: value,
	DL: value,
	LB: value,
	DB: value,
	SKILL: value,
	ST: value,
});

const buildPositional = (
	pick: (group: PositionGroup) => number,
): Record<PositionGroup, number> => {
	const positional = positionalOf(CENTER);
	for (const group of POSITION_GROUPS) {
		positional[group] = pick(group);
	}
	return positional;
};

export const NEUTRAL_TRAITS: ExecutiveTraits = {
	version: 1,
	winNow: CENTER,
	pickValue: CENTER,
	riskTolerance: CENTER,
	capDiscipline: CENTER,
	activity: CENTER,
	endowment: CENTER,
	candor: CENTER,
	positional: positionalOf(CENTER),
};

const SCALAR_KEYS = [
	"winNow",
	"pickValue",
	"riskTolerance",
	"capDiscipline",
	"activity",
	"endowment",
] as const satisfies readonly ScalarKey[];

const ALL_SCALAR_KEYS = [
	...SCALAR_KEYS,
	"candor",
] as const satisfies readonly ScalarKey[];

// candor is a free draw, not an archetype lean, and comes after the six scalars in the stream
export const drawTraits = (
	archetype: ExecutiveArchetype,
	rng: () => number,
): ExecutiveTraits => {
	const { positionalLean, ...means } = ARCHETYPE_MEANS[archetype];
	const scalars = drawAttributes(SCALAR_KEYS, means, rng, TRAIT_SPREAD);
	const candor = rng();
	const positional = drawAttributes(
		POSITION_GROUPS,
		positionalLean,
		rng,
		TRAIT_SPREAD,
	);
	return { version: 1, ...scalars, candor, positional };
};

// With fixed GMs, only `all` moves and the mean of both together lands on 0.5,
// so a batch of hires into a league that already has GMs keeps it neutral
export const centerLeagueTraits = (
	all: ExecutiveTraits[],
	fixed: readonly ExecutiveTraits[] = [],
): ExecutiveTraits[] => {
	const scalars = centerAttributes(ALL_SCALAR_KEYS, all, fixed);
	const positional = centerAttributes(
		POSITION_GROUPS,
		all.map((t) => t.positional),
		fixed.map((t) => t.positional),
	);
	return all.map((_, i) => ({
		version: 1,
		...scalars[i]!,
		positional: positional[i]!,
	}));
};

export type ExecutiveKnobs = {
	strategyThreshold: number;
	rebuildThreshold: number;
	strategyWeight: number;
	pickValueMultiplier: number;
	riskAversion: number;
	positionalMultiplier: Record<PositionGroup, number>;
	contractsFactorScale: number;
	activityWeight: number;
	endowmentMultiplier: number;
	tradeAttemptWeight: number;
	draftPositionWeight: Record<PositionGroup, number>;
	draftAgeLogStep: number;
	faPositionWeight: Record<PositionGroup, number>;
	faAgeLogStep: number;
	faPriceExponent: number;
	capReserveFraction: number;
	contractYearsShift: number;
	dropLoyalty: number;
	resignLoyalty: number;
};

const logScale = (x: number, max: number) =>
	Math.exp((x - CENTER) * 2 * Math.log(max));

const endowmentMultiplier = (e: number) =>
	e < CENTER
		? Math.exp((e - CENTER) * 2 * -Math.log(ENDOWMENT_MIN))
		: logScale(e, ENDOWMENT_MAX);

const powered = (
	base: Record<PositionGroup, number>,
	exponent: number,
): Record<PositionGroup, number> =>
	buildPositional((group) => base[group] ** exponent);

const centered = (x: number) => (x - CENTER) * 2;

const retentionKnobs = (t: ExecutiveTraits) => {
	const endowment = endowmentMultiplier(t.endowment);
	return {
		dropLoyalty: endowment ** DROP_LOYALTY_EXPONENT,
		resignLoyalty: endowment ** RESIGN_LOYALTY_EXPONENT,
	};
};

const marketKnobs = (t: ExecutiveTraits) => ({
	draftAgeLogStep: DRAFT_AGE_LOG_STEP * centered(t.winNow),
	faAgeLogStep: FA_AGE_LOG_STEP * centered(t.winNow),
	faPriceExponent: Math.max(
		0,
		FA_PRICE_EXPONENT_MAX * centered(t.capDiscipline),
	),
	capReserveFraction: Math.max(0, centered(t.capDiscipline)) * CAP_RESERVE_MAX,
	contractYearsShift:
		RISK_YEARS * centered(t.riskTolerance) -
		CAP_YEARS * centered(t.capDiscipline),
});

export const traitsToKnobs = (t: ExecutiveTraits): ExecutiveKnobs => {
	const positionalMultiplier = buildPositional((group) =>
		logScale(t.positional[group], POSITIONAL_MAX),
	);
	const strategyThreshold =
		THRESHOLD_BASE + (t.winNow - CENTER) * THRESHOLD_SLOPE;
	const activityWeight = 1 + (t.activity - CENTER);
	return {
		strategyThreshold,
		rebuildThreshold: -(2 * THRESHOLD_BASE - strategyThreshold),
		strategyWeight: logScale(t.winNow, STRATEGY_WEIGHT_MAX),
		pickValueMultiplier: logScale(t.pickValue, PICK_VALUE_MAX),
		riskAversion: RISK_BASE + (CENTER - t.riskTolerance) * RISK_SLOPE,
		positionalMultiplier,
		contractsFactorScale: 1 + (t.capDiscipline - CENTER) * CONTRACTS_SLOPE,
		activityWeight,
		endowmentMultiplier: endowmentMultiplier(t.endowment),
		tradeAttemptWeight: activityWeight ** ACTIVITY_SHARPNESS,
		draftPositionWeight: powered(positionalMultiplier, DRAFT_POSITION_EXPONENT),
		faPositionWeight: powered(positionalMultiplier, FA_POSITION_EXPONENT),
		...marketKnobs(t),
		...retentionKnobs(t),
	};
};

export type TeamTraits = {
	knobs: ExecutiveKnobs;
	draftedByGm: (draft: { tid: number; year: number }) => boolean;
};

export type TraitContext = {
	forTeam: (tid: number) => TeamTraits | undefined;
	pickInitiator: (aiTids: readonly number[]) => number;
};
