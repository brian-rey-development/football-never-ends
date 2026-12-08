import type {
	CoachScheme,
	CoachTraits,
	DefenseScheme,
} from "../../../../common/executiveTypes.ts";
import {
	TENDENCY_SD,
	type DefenseLean,
	type TeamScheme,
} from "@fne/football/sim";
import {
	ATTRIBUTE_CENTER,
	ATTRIBUTE_SPREAD,
} from "../kernel/attributes/engine.ts";
import { DEFENSE_CALL_LEAN, OFFENSE_PASS_LEAN } from "../kernel/coachSpec.ts";

// One standard deviation of coach skill is one percent on every unit he leads, the size feat/coaching calibrated for a head coach
export const COACH_SKILL_SCALE = 0.01;

// A defensive scheme lifts its strength by one percent and pays for it with half a percent on each of the other two, so a scheme moves the shape of a defense and not its total
export const SCHEME_STRENGTH_TILT = 0.01;
export const SCHEME_WEAKNESS_TILT = -0.005;

// One standard deviation of aggressiveness adds this to the log-odds of a blitz, the same coach who goes for it on fourth down sends more rushers
export const BLITZ_LEAN_PER_AGGRESSIVENESS = 0.2;

// NFL teams' penalty rates differ by 6.7 percent of the league rate per standard deviation net of luck (2015 to 2025), and about 5 percent goes away with a new head coach (check-penalty-spread.ts)
export const PENALTY_SPREAD_PER_SD = 0.05;

export const OFFENSE_COMPOSITES = [
	"passingAccuracy",
	"passingDeep",
	"passingVision",
	"rushing",
	"catching",
	"gettingOpen",
	"passBlocking",
	"runBlocking",
	"avoidingSacks",
	"ballSecurity",
] as const;

export const DEFENSE_COMPOSITES = [
	"passRushing",
	"runStopping",
	"passCoverage",
	"tackling",
] as const;

type TiltedComposite = "passRushing" | "runStopping" | "passCoverage";

const TILTED: readonly TiltedComposite[] = [
	"passRushing",
	"runStopping",
	"passCoverage",
];

const SCHEME_STRENGTH: Record<DefenseScheme, TiltedComposite> = {
	fourThree: "runStopping",
	threeFour: "passRushing",
	nickel: "passCoverage",
};

const OFFENSE_POSITIONS: ReadonlySet<string> = new Set([
	"QB",
	"RB",
	"WR",
	"TE",
	"OL",
]);

const DEFENSE_POSITIONS: ReadonlySet<string> = new Set(["DL", "LB", "CB", "S"]);

// Athleticism, speed, endurance and the kicking composites stay as rated, because a coach teaches technique and does not make a body faster or a leg stronger
export type CoachGameEffects = {
	scheme: TeamScheme | undefined;
	composites: Readonly<Record<string, number>> | undefined;
	offenseOvr: number;
	defenseOvr: number;
};

export const NEUTRAL_GAME_EFFECTS: CoachGameEffects = {
	scheme: undefined,
	composites: undefined,
	offenseOvr: 1,
	defenseOvr: 1,
};

const spreads = (value: number) =>
	(value - ATTRIBUTE_CENTER) / ATTRIBUTE_SPREAD;

export const skillFactor = (skill: number) =>
	1 + COACH_SKILL_SCALE * spreads(skill);

export const penaltyFactor = (discipline: number) =>
	1 - PENALTY_SPREAD_PER_SD * spreads(discipline);

export const fourthDownTendency = (aggressiveness: number) =>
	spreads(aggressiveness) * TENDENCY_SD;

export const defenseLean = (
	defense: DefenseScheme,
	aggressiveness: number,
): DefenseLean => {
	const lean = DEFENSE_CALL_LEAN[defense];
	return {
		...lean,
		blitz: lean.blitz + BLITZ_LEAN_PER_AGGRESSIVENESS * spreads(aggressiveness),
	};
};

const schemeTilt = (defense: DefenseScheme, composite: TiltedComposite) =>
	composite === SCHEME_STRENGTH[defense]
		? SCHEME_STRENGTH_TILT
		: SCHEME_WEAKNESS_TILT;

const compositeFactors = (
	offense: number,
	defense: number,
	scheme: CoachScheme | undefined,
) => {
	const factors: Record<string, number> = {};
	for (const key of OFFENSE_COMPOSITES) {
		factors[key] = offense;
	}
	for (const key of DEFENSE_COMPOSITES) {
		factors[key] = defense;
	}
	if (scheme) {
		for (const key of TILTED) {
			factors[key] = defense * (1 + schemeTilt(scheme.defense, key));
		}
	}
	return factors;
};

export const coachGameEffects = (
	traits: CoachTraits,
	scheme: CoachScheme | undefined,
): CoachGameEffects => {
	const offenseOvr = skillFactor(traits.offense);
	const defenseOvr = skillFactor(traits.defense);
	if (scheme === undefined && offenseOvr === 1 && defenseOvr === 1) {
		return NEUTRAL_GAME_EFFECTS;
	}
	return {
		scheme: scheme && {
			passLean: OFFENSE_PASS_LEAN[scheme.offense],
			fourthDown: fourthDownTendency(traits.aggressiveness),
			defense: defenseLean(scheme.defense, traits.aggressiveness),
		},
		composites: compositeFactors(offenseOvr, defenseOvr, scheme),
		offenseOvr,
		defenseOvr,
	};
};

// The factor of every composite, in the order of the keys given, so the game loop reads an array and not a record
export const compositeFactorList = (
	effects: CoachGameEffects,
	keys: readonly string[],
) => keys.map((key) => effects.composites?.[key] ?? 1);

// Position ovrs are half of every unit factor in the game sim, so a coach has to lift them with the composites or the line would get half of what the quarterback gets. Returns the same object when nothing changes.
export const scaleOvrs = <T extends Record<string, number> | undefined>(
	ovrs: T,
	effects: CoachGameEffects,
): T => {
	if (
		ovrs === undefined ||
		(effects.offenseOvr === 1 && effects.defenseOvr === 1)
	) {
		return ovrs;
	}
	const scaled: Record<string, number> = { ...ovrs };
	for (const [pos, ovr] of Object.entries(scaled)) {
		if (OFFENSE_POSITIONS.has(pos)) {
			scaled[pos] = ovr * effects.offenseOvr;
		} else if (DEFENSE_POSITIONS.has(pos)) {
			scaled[pos] = ovr * effects.defenseOvr;
		}
	}
	return scaled as T;
};
