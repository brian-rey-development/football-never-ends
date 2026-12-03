import type {
	CoachExecutive,
	ExecutiveTraits,
	GmExecutive,
	OwnerExecutive,
	OwnerTraits,
	CoachTraits,
} from "../../../../common/executiveTypes.ts";
import { NEUTRAL_COACH_TRAITS } from "../kernel/coachSpec.ts";
import { NEUTRAL_OWNER_TRAITS } from "../kernel/ownerSpec.ts";
import type { MeetingContext } from "../meetings/resolve.ts";

const USER_TID = 3;
export const SEASON = 2030;
export const WEEK = 6;
const PRESEASON_PHASE = 0;
const REGULAR_SEASON_PHASE = 1;

const base = (eid: number) => ({
	eid,
	firstName: "Pat",
	lastName: "Doe",
	gender: "male" as const,
	born: { year: 1970 },
	tenures: [
		{
			tid: USER_TID,
			start: { season: 2020, phase: PRESEASON_PHASE as 0 },
		},
	],
	memories: [],
	quotes: [],
});

export const owner = (
	traits: Partial<OwnerTraits> = {},
	archetype: OwnerExecutive["archetype"] = "steward",
): OwnerExecutive => ({
	...base(100),
	role: "owner",
	background: "inheritance",
	archetype,
	traits: { ...NEUTRAL_OWNER_TRAITS, ...traits },
});

export const coach = (
	traits: Partial<CoachTraits> = {},
	archetype: CoachExecutive["archetype"] = "teacher",
): CoachExecutive => ({
	...base(200),
	role: "coach",
	background: "positionCoach",
	archetype,
	traits: { ...NEUTRAL_COACH_TRAITS, ...traits },
	scheme: { offense: "westCoast", defense: "fourThree" },
	collegeStints: [],
});

const NEUTRAL_GM_TRAITS: ExecutiveTraits = {
	version: 1,
	winNow: 0.5,
	pickValue: 0.5,
	riskTolerance: 0.5,
	capDiscipline: 0.5,
	activity: 0.5,
	endowment: 0.5,
	candor: 0.5,
	positional: { QB: 1, OL: 1, DL: 1, LB: 1, DB: 1, SKILL: 1, ST: 1 },
};

export const gm = (
	traits: Partial<ExecutiveTraits> = {},
	archetype: GmExecutive["archetype"] = "opportunist",
): GmExecutive => ({
	...base(300),
	tenures: [{ tid: 9, start: { season: 2020, phase: PRESEASON_PHASE as 0 } }],
	role: "gm",
	background: "assistantGm",
	archetype,
	traits: { ...NEUTRAL_GM_TRAITS, ...traits },
	voice: {
		sentenceParts: 2,
		formality: 0.5,
		bluntness: 0.5,
		tics: ["listen"],
		ticRate: 0.6,
	},
});

export const context = (
	overrides: Partial<MeetingContext> = {},
): MeetingContext => ({
	seed: 99,
	season: SEASON,
	week: WEEK,
	phase: REGULAR_SEASON_PHASE,
	facts: { winPct: 0.5, ownerMood: 0.5 },
	lineFacts: {
		team: "Chicago",
		rival: "Boston",
		coach: "Miller",
		player: "Jalen Brooks",
		record: "5-5",
		lastRecord: "9-8",
	},
	block: {
		phase: REGULAR_SEASON_PHASE,
		budgetOn: true,
		budgetLevels: { coaching: 40, facilities: 40 },
		noPressure: false,
		hasYoungPlayer: true,
		hasCoach: true,
	},
	expenseRanks: { coaching: "twelfth", facilities: "twentieth" },
	stance: "wouldListen",
	playerPid: 12,
	...overrides,
});
