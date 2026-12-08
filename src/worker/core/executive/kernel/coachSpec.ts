import type {
	CoachArchetype,
	CoachBackground,
	CoachTraits,
	DefenseScheme,
	OffenseScheme,
	PositionGroup,
} from "../../../../common/executiveTypes.ts";
import type { DefenseLean } from "@fne/football/sim";
import { neutralAttributes } from "./attributes/engine.ts";

export const COACH_KEYS = [
	"development",
	"offense",
	"defense",
	"aggressiveness",
	"youth",
] as const satisfies readonly Exclude<keyof CoachTraits, "version">[];

export type CoachKey = (typeof COACH_KEYS)[number];

// Drawn from their own stream, so the five above keep the values every saved league already has
export const COACH_ADDED_KEYS = [
	"discipline",
	"talentEvaluation",
	"gameManagement",
	"leadership",
	"staffManagement",
	"adaptability",
	"preparation",
	"errorTolerance",
	"autonomy",
	"orientation",
	"flexibility",
] as const satisfies readonly Exclude<keyof CoachTraits, "version">[];

export const COACH_ALL_KEYS = [...COACH_KEYS, ...COACH_ADDED_KEYS] as const;

// The three skills a front office grades a coach on, the rest are style
export const COACH_SKILLS = [
	"development",
	"offense",
	"defense",
] as const satisfies readonly CoachKey[];

// Graded on screen. Reputation averages only COACH_SKILLS, so talent evaluation does not change who gets hired
export const COACH_GRADED = [...COACH_SKILLS, "talentEvaluation"] as const;

export type CoachGraded = (typeof COACH_GRADED)[number];

export const COACH_ARCHETYPES = [
	"offensiveMind",
	"defensiveMind",
	"teacher",
	"motivator",
	"gameManager",
] as const satisfies readonly CoachArchetype[];

export const COACH_MEANS: Record<
	CoachArchetype,
	Partial<Record<(typeof COACH_ALL_KEYS)[number], number>>
> = {
	offensiveMind: { offense: 0.72, defense: 0.42, aggressiveness: 0.65 },
	defensiveMind: { defense: 0.72, offense: 0.42, aggressiveness: 0.4 },
	teacher: {
		development: 0.75,
		youth: 0.72,
		talentEvaluation: 0.62,
		errorTolerance: 0.65,
	},
	motivator: {
		offense: 0.55,
		defense: 0.55,
		development: 0.55,
		leadership: 0.7,
		discipline: 0.58,
	},
	gameManager: {
		aggressiveness: 0.25,
		youth: 0.3,
		development: 0.45,
		gameManagement: 0.7,
		preparation: 0.62,
	},
};

const LIKELY = 3;
const POSSIBLE = 1;

const COACH_BACKGROUNDS: readonly CoachBackground[] = [
	"offensiveCoordinator",
	"defensiveCoordinator",
	"collegeHeadCoach",
	"positionCoach",
	"specialTeams",
	"formerPlayer",
];

const LIKELY_BACKGROUNDS: Record<CoachArchetype, CoachBackground[]> = {
	offensiveMind: ["offensiveCoordinator"],
	defensiveMind: ["defensiveCoordinator"],
	teacher: ["positionCoach", "collegeHeadCoach"],
	motivator: ["collegeHeadCoach", "formerPlayer"],
	gameManager: ["specialTeams", "defensiveCoordinator"],
};

export const coachBackgroundWeights = (
	archetype: CoachArchetype,
): (readonly [CoachBackground, number])[] =>
	COACH_BACKGROUNDS.map((background) => [
		background,
		LIKELY_BACKGROUNDS[archetype].includes(background) ? LIKELY : POSSIBLE,
	]);

export const OFFENSE_SCHEMES = [
	"westCoast",
	"airRaid",
	"spread",
	"proStyle",
	"powerRun",
] as const satisfies readonly OffenseScheme[];

export const DEFENSE_SCHEMES = [
	"fourThree",
	"threeFour",
	"nickel",
] as const satisfies readonly DefenseScheme[];

// Log odds added to the pass rate of every situation, the same scale as the college families. The NFL's most and least pass heavy staffs sit about 0.4 apart.
export const OFFENSE_PASS_LEAN: Record<OffenseScheme, number> = {
	airRaid: 0.3,
	spread: 0.15,
	westCoast: 0.05,
	proStyle: -0.1,
	powerRun: -0.3,
};

// Log odds added to the league's chance of a blitz, of a lighter front and of a two-high shell on every snap (defensiveCall.ts). Set by hand, because nflverse play-by-play has no blitz, box or shell to fit a staff's spread from: the leans keep a staff's blitz share between about 20 and 40 percent and its two-high share between 40 and 62, inside the spread public charting shows across NFL staffs, and they sum to zero over the three schemes so a league of them calls about the league's mix
export const DEFENSE_CALL_LEAN: Record<DefenseScheme, DefenseLean> = {
	fourThree: { blitz: -0.3, front: -0.5, twoHigh: -0.4 },
	threeFour: { blitz: 0.6, front: 0, twoHigh: -0.1 },
	nickel: { blitz: -0.3, front: 0.5, twoHigh: 0.5 },
};

// How much each scheme leans on a position group when the GM looks for players, multiplied into the GM's own positional lean
export const SCHEME_DEMAND: Record<
	OffenseScheme | DefenseScheme,
	Partial<Record<PositionGroup, number>>
> = {
	airRaid: { QB: 1.06, SKILL: 1.06, OL: 0.97 },
	spread: { QB: 1.04, SKILL: 1.04 },
	westCoast: { QB: 1.04, SKILL: 1.02 },
	proStyle: { OL: 1.03, QB: 1.02 },
	powerRun: { OL: 1.06, SKILL: 1.02, QB: 0.97 },
	fourThree: { DL: 1.05, LB: 1.01 },
	threeFour: { LB: 1.05, DL: 0.98 },
	nickel: { DB: 1.05, LB: 0.97 },
};

const OFFENSE_BY_ARCHETYPE: Record<CoachArchetype, OffenseScheme[]> = {
	offensiveMind: ["airRaid", "spread", "westCoast"],
	defensiveMind: ["proStyle", "powerRun", "westCoast"],
	teacher: ["westCoast", "proStyle", "spread"],
	motivator: ["proStyle", "spread", "powerRun"],
	gameManager: ["proStyle", "powerRun", "westCoast"],
};

const DEFENSE_BY_ARCHETYPE: Record<CoachArchetype, DefenseScheme[]> = {
	offensiveMind: ["nickel", "fourThree"],
	defensiveMind: ["threeFour", "nickel", "fourThree"],
	teacher: ["fourThree", "threeFour"],
	motivator: ["fourThree", "threeFour", "nickel"],
	gameManager: ["fourThree", "threeFour"],
};

export const offenseWeights = (archetype: CoachArchetype) =>
	OFFENSE_SCHEMES.map(
		(scheme) =>
			[
				scheme,
				OFFENSE_BY_ARCHETYPE[archetype].includes(scheme) ? LIKELY : POSSIBLE,
			] as const,
	);

export const defenseWeights = (archetype: CoachArchetype) =>
	DEFENSE_SCHEMES.map(
		(scheme) =>
			[
				scheme,
				DEFENSE_BY_ARCHETYPE[archetype].includes(scheme) ? LIKELY : POSSIBLE,
			] as const,
	);

export const NEUTRAL_COACH_TRAITS: CoachTraits = {
	version: 2,
	...neutralAttributes(COACH_ALL_KEYS),
};

export const COACH_MIN_AGE = 34;
export const COACH_MAX_AGE = 66;
// How long the founding coaches have already been in their jobs
export const COACH_MAX_YEARS_IN_JOB = 8;
