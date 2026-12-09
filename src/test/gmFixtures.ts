import { PHASE } from "../common/constants.ts";
import type {
	CoachExecutive,
	DcExecutive,
	GmExecutive,
	OcExecutive,
	OwnerExecutive,
	ExecutiveTenure,
	ExecutiveTraits,
	TenureMark,
} from "../common/executiveTypes.ts";
import {
	NEUTRAL_COACH_TRAITS,
	NEUTRAL_TRAITS,
} from "../worker/core/executive/testing/internals.ts";

const START_MARK: TenureMark = {
	season: 2000,
	phase: PHASE.PRESEASON,
};

export const withTraits = (
	overrides: Partial<ExecutiveTraits>,
): ExecutiveTraits => ({ ...NEUTRAL_TRAITS, ...overrides });

export const makeGm = ({
	eid,
	tid,
	traits = NEUTRAL_TRAITS,
	tenures,
}: {
	eid: number;
	tid: number;
	traits?: ExecutiveTraits;
	tenures?: ExecutiveTenure[];
}): GmExecutive => ({
	eid,
	role: "gm",
	firstName: "Test",
	lastName: `Gm${eid}`,
	gender: "male",
	born: { year: 1970 },
	background: "assistantGm",
	archetype: "traditionalist",
	traits,
	voice: {
		sentenceParts: 1,
		formality: 0.5,
		bluntness: 0.5,
		tics: [],
		ticRate: 0,
	},
	tenures: tenures ?? [{ tid, start: START_MARK }],
	memories: [],
	quotes: [],
});

export const makeOwner = (eid: number, tid: number): OwnerExecutive => ({
	eid,
	role: "owner",
	firstName: "Test",
	lastName: `Owner${eid}`,
	gender: "male",
	born: { year: 1950 },
	background: "finance",
	archetype: "steward",
	traits: {
		version: 1,
		ambition: 0.5,
		patience: 0.5,
		frugality: 0.5,
		involvement: 0.5,
	},
	tenures: [{ tid, start: START_MARK }],
	memories: [],
	quotes: [],
});

export const makeCoach = (eid: number, tid: number): CoachExecutive => ({
	eid,
	role: "coach",
	firstName: "Test",
	lastName: `Coach${eid}`,
	gender: "male",
	born: { year: 1965 },
	background: "offensiveCoordinator",
	archetype: "teacher",
	traits: { ...NEUTRAL_COACH_TRAITS },
	scheme: { offense: "proStyle", defense: "fourThree" },
	collegeStints: [],
	tenures: [{ tid, start: START_MARK }],
	memories: [],
	quotes: [],
});

const coordinatorBase = (eid: number, head: CoachExecutive) => ({
	eid,
	firstName: "Test",
	lastName: `Coordinator${eid}`,
	gender: "male" as const,
	born: { year: 1975 },
	tenures: [
		{
			tid: head.tenures[0]!.tid,
			start: head.tenures[0]!.start,
			hcEid: head.eid,
		},
	],
	memories: [],
	quotes: [],
});

const makeOc = (eid: number, head: CoachExecutive): OcExecutive => ({
	...coordinatorBase(eid, head),
	role: "oc",
	background: "quarterbacksCoach",
	archetype: "playCaller",
	traits: {
		version: 1,
		passingKnowledge: 0.5,
		rushingKnowledge: 0.5,
		qbDevelopment: 0.5,
		playDesign: 0.5,
		playCalling: 0.5,
		personnelUtilization: 0.5,
		adaptability: 0.5,
	},
	scheme: head.scheme.offense,
});

const makeDc = (eid: number, head: CoachExecutive): DcExecutive => ({
	...coordinatorBase(eid, head),
	role: "dc",
	background: "linebackersCoach",
	archetype: "teacher",
	traits: {
		version: 1,
		passRushKnowledge: 0.5,
		coverageKnowledge: 0.5,
		runDefenseKnowledge: 0.5,
		playerDevelopment: 0.5,
		playDesign: 0.5,
		playCalling: 0.5,
		personnelUtilization: 0.5,
		adaptability: 0.5,
		blitzRate: 0.5,
	},
	scheme: head.scheme.defense,
});

const OC_EID_OFFSET = 10_000;
const DC_EID_OFFSET = 20_000;

// The two coordinators a head coach brings, running that coach's schemes
export const coordinatorsOf = (head: CoachExecutive) => [
	makeOc(head.eid + OC_EID_OFFSET, head),
	makeDc(head.eid + DC_EID_OFFSET, head),
];
