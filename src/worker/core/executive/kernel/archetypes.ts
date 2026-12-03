import type {
	ExecutiveArchetype,
	ExecutiveBackground,
	ExecutiveTraits,
	PositionGroup,
} from "../../../../common/executiveTypes.ts";
import {
	BACKGROUND_FAMILY,
	BACKGROUNDS,
	type BackgroundFamily,
} from "../../../../common/executiveBackgrounds.ts";

type ArchetypeMeans = Omit<
	ExecutiveTraits,
	"version" | "positional" | "candor"
> & { positionalLean: Partial<Record<PositionGroup, number>> };

const STRONG_LEAN = 0.75;

export const ARCHETYPE_MEANS: Record<ExecutiveArchetype, ArchetypeMeans> = {
	gambler: {
		winNow: 0.8,
		pickValue: 0.25,
		riskTolerance: 0.75,
		capDiscipline: 0.4,
		activity: 0.75,
		endowment: 0.45,
		positionalLean: {},
	},
	draftBuilder: {
		winNow: 0.25,
		pickValue: 0.8,
		riskTolerance: 0.35,
		capDiscipline: 0.55,
		activity: 0.3,
		endowment: 0.6,
		positionalLean: {},
	},
	accountant: {
		winNow: 0.45,
		pickValue: 0.55,
		riskTolerance: 0.25,
		capDiscipline: 0.85,
		activity: 0.45,
		endowment: 0.5,
		positionalLean: {},
	},
	traditionalist: {
		winNow: 0.55,
		pickValue: 0.5,
		riskTolerance: 0.4,
		capDiscipline: 0.5,
		activity: 0.4,
		endowment: 0.75,
		positionalLean: { QB: STRONG_LEAN, OL: STRONG_LEAN, DL: STRONG_LEAN },
	},
	opportunist: {
		winNow: 0.5,
		pickValue: 0.5,
		riskTolerance: 0.55,
		capDiscipline: 0.45,
		activity: 0.8,
		endowment: 0.2,
		positionalLean: {},
	},
};

const LISTED_WEIGHT = 3;
const OTHER_WEIGHT = 1;

const LIKELY_FAMILIES: Record<ExecutiveArchetype, BackgroundFamily[]> = {
	gambler: ["formerPlayer", "assistantGm"],
	draftBuilder: ["collegeScouting", "assistantGm"],
	accountant: ["capologist", "analytics", "assistantGm"],
	traditionalist: ["collegeScouting", "formerPlayer", "assistantGm"],
	opportunist: ["capologist", "analytics", "assistantGm"],
};

const weightsFor = (
	archetype: ExecutiveArchetype,
): [ExecutiveBackground, number][] =>
	BACKGROUNDS.map((background) => [
		background,
		LIKELY_FAMILIES[archetype].includes(BACKGROUND_FAMILY[background])
			? LISTED_WEIGHT
			: OTHER_WEIGHT,
	]);

export const BACKGROUND_WEIGHTS: Record<
	ExecutiveArchetype,
	[ExecutiveBackground, number][]
> = {
	gambler: weightsFor("gambler"),
	draftBuilder: weightsFor("draftBuilder"),
	accountant: weightsFor("accountant"),
	traditionalist: weightsFor("traditionalist"),
	opportunist: weightsFor("opportunist"),
};

export const POSITION_GROUP: Record<string, PositionGroup> = {
	QB: "QB",
	RB: "SKILL",
	WR: "SKILL",
	TE: "SKILL",
	OL: "OL",
	DL: "DL",
	LB: "LB",
	CB: "DB",
	S: "DB",
	K: "ST",
	P: "ST",
	KR: "ST",
	PR: "ST",
};
