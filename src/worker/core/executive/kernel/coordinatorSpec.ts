import type {
	DcArchetype,
	DcBackground,
	DcTraits,
	OcArchetype,
	OcBackground,
	OcTraits,
} from "../../../../common/executiveTypes.ts";

import { neutralAttributes } from "./attributes/engine.ts";

type TraitKey<T> = Exclude<keyof T, "version">;

type RoleSpec<A extends string, B extends string, K extends string> = {
	// A seeded draw picks by position, so reordering would change existing leagues
	archetypes: readonly A[];
	// Drawn around one shared value for the person
	knowledge: readonly K[];
	// Each drawn on its own, in this order after the knowledge
	others: readonly K[];
	means: Record<A, Partial<Record<K, number>>>;
	backgrounds: readonly B[];
	likely: Record<A, readonly B[]>;
};

export const OC_SPEC: RoleSpec<
	OcArchetype,
	OcBackground,
	TraitKey<OcTraits>
> = {
	archetypes: [
		"passArchitect",
		"runDesigner",
		"quarterbackTutor",
		"playCaller",
	],
	knowledge: ["passingKnowledge", "rushingKnowledge"],
	others: [
		"qbDevelopment",
		"playDesign",
		"playCalling",
		"personnelUtilization",
		"adaptability",
	],
	means: {
		passArchitect: { passingKnowledge: 0.65, playDesign: 0.6 },
		runDesigner: { rushingKnowledge: 0.65, personnelUtilization: 0.6 },
		quarterbackTutor: { qbDevelopment: 0.72, passingKnowledge: 0.55 },
		playCaller: { playCalling: 0.7, adaptability: 0.6 },
	},
	backgrounds: [
		"quarterbacksCoach",
		"receiversCoach",
		"runningBacksCoach",
		"offensiveLineCoach",
		"collegeCoordinator",
		"formerPlayer",
	],
	likely: {
		passArchitect: ["quarterbacksCoach", "receiversCoach"],
		runDesigner: ["runningBacksCoach", "offensiveLineCoach"],
		quarterbackTutor: ["quarterbacksCoach", "formerPlayer"],
		playCaller: ["collegeCoordinator"],
	},
};

export const DC_SPEC: RoleSpec<
	DcArchetype,
	DcBackground,
	TraitKey<DcTraits>
> = {
	archetypes: [
		"pressureCaller",
		"coverageTechnician",
		"frontBuilder",
		"teacher",
	],
	knowledge: ["passRushKnowledge", "coverageKnowledge", "runDefenseKnowledge"],
	others: [
		"playerDevelopment",
		"playDesign",
		"playCalling",
		"personnelUtilization",
		"adaptability",
		"blitzRate",
	],
	means: {
		pressureCaller: { passRushKnowledge: 0.62, blitzRate: 0.72 },
		coverageTechnician: { coverageKnowledge: 0.65, blitzRate: 0.38 },
		frontBuilder: { runDefenseKnowledge: 0.65, blitzRate: 0.45 },
		teacher: { playerDevelopment: 0.72 },
	},
	backgrounds: [
		"defensiveLineCoach",
		"linebackersCoach",
		"defensiveBacksCoach",
		"collegeCoordinator",
		"formerPlayer",
	],
	likely: {
		pressureCaller: ["linebackersCoach", "collegeCoordinator"],
		coverageTechnician: ["defensiveBacksCoach"],
		frontBuilder: ["defensiveLineCoach", "linebackersCoach"],
		teacher: ["formerPlayer", "defensiveBacksCoach"],
	},
};

export const NEUTRAL_OC_TRAITS: OcTraits = {
	version: 1,
	...neutralAttributes([...OC_SPEC.knowledge, ...OC_SPEC.others]),
} as OcTraits;

export const NEUTRAL_DC_TRAITS: DcTraits = {
	version: 1,
	...neutralAttributes([...DC_SPEC.knowledge, ...DC_SPEC.others]),
} as DcTraits;

// How alike one person's knowledge attributes are. Each still spreads like any attribute, and their mean keeps about 93 percent of that spread, where independent draws would keep under 71.
export const KNOWLEDGE_CORRELATION = 0.8;

export const COORDINATOR_MIN_AGE = 31;
export const COORDINATOR_MAX_AGE = 64;
