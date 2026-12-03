import { PHASE } from "../common/constants.ts";
import type {
	CoachExecutive,
	GmExecutive,
	OwnerExecutive,
	ExecutiveTenure,
	ExecutiveTraits,
	TenureMark,
} from "../common/executiveTypes.ts";
import { NEUTRAL_TRAITS } from "../worker/core/executive/testing/internals.ts";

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
	traits: {
		version: 1,
		development: 0.5,
		offense: 0.5,
		defense: 0.5,
		aggressiveness: 0.5,
		youth: 0.5,
	},
	scheme: { offense: "proStyle", defense: "fourThree" },
	collegeStints: [],
	tenures: [{ tid, start: START_MARK }],
	memories: [],
	quotes: [],
});
