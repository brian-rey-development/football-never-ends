import { PHASE } from "../../../../common/constants.ts";
import type {
	CoachExecutive,
	ExecutiveTenure,
} from "../../../../common/executiveTypes.ts";
import type { PlayerBioInfoProcessed } from "../../../../common/types/player.ts";
import { buildCoach, type StaffInput } from "../staff/generate.ts";
import { COACH_ARCHETYPES, NEUTRAL_COACH_TRAITS } from "../kernel/coachSpec.ts";

export const SEED = 777;
export const SEASON = 2030;
export const AT = { season: SEASON, phase: PHASE.DRAFT_LOTTERY, eventEid: 500 };
const FIRST_EID = 1000;

const cumulative = (weights: Record<string, number>): [string, number][] => {
	let total = 0;
	return Object.entries(weights).map(([name, weight]) => {
		total += weight;
		return [name, total];
	});
};

const NAMES = Object.fromEntries(
	Array.from({ length: 400 }, (_, i) => [`Name${i}`, 1]),
);

const BIO: PlayerBioInfoProcessed = {
	countries: { USA: { first: cumulative(NAMES), last: cumulative(NAMES) } },
	frequencies: [["USA", 1]],
	default: { colleges: [], fractionSkipCollege: 0, races: [] },
} as unknown as PlayerBioInfoProcessed;

export const staffInput = (
	overrides: Partial<StaffInput> = {},
): StaffInput => ({
	seed: SEED,
	at: AT,
	bios: { male: BIO, female: BIO },
	leagueGender: "male",
	firstEid: FIRST_EID,
	taken: new Set(),
	founding: false,
	...overrides,
});

export const tenureOf = (
	tid: number,
	startSeason: number,
	endSeason?: number,
	extra: Partial<ExecutiveTenure> = {},
): ExecutiveTenure => ({
	tid,
	start: { season: startSeason, phase: PHASE.PRESEASON },
	...(endSeason === undefined
		? {}
		: { end: { season: endSeason, phase: PHASE.DRAFT_LOTTERY } }),
	...extra,
});

// A coach with every trait at the same level, so a test can say how good he is without picking traits one by one
export const coachOf = (
	eid: number,
	overrides: Partial<CoachExecutive> = {},
	level = 0.5,
): CoachExecutive => {
	const built = buildCoach(
		staffInput(),
		undefined,
		eid,
		COACH_ARCHETYPES[eid % COACH_ARCHETYPES.length]!,
	);
	return {
		...built,
		born: { year: SEASON - 45 },
		traits: {
			...NEUTRAL_COACH_TRAITS,
			development: level,
			offense: level,
			defense: level,
			discipline: level,
		},
		...overrides,
	};
};
