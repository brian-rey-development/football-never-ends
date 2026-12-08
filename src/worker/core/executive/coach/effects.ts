import type {
	CoachScheme,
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
import { DC_SPEC, OC_SPEC } from "../kernel/coordinatorSpec.ts";
import type { TeamStaff } from "../kernel/staffContext.ts";

// One standard deviation of a coordinator's knowledge is one percent on every unit it covers, the size feat/coaching calibrated for a coach
export const COACH_SKILL_SCALE = 0.01;

// A defensive scheme lifts its strength by one percent and pays for it with half a percent on each of the other two, so a scheme moves the shape of a defense and not its total
export const SCHEME_STRENGTH_TILT = 0.01;
export const SCHEME_WEAKNESS_TILT = -0.005;

// One standard deviation of the defensive coordinator's blitz rate adds this to the log-odds of a blitz, which keeps most staffs inside the 20 to 40 percent range of DEFENSE_CALL_LEAN
export const BLITZ_LEAN_PER_BLITZ_RATE = 0.2;

// NFL teams' penalty rates differ by 6.7 percent of the league rate per standard deviation net of luck (2015 to 2025), and 5.3 percent goes away with a new head coach (check-penalty-spread.ts), rounded to 5
export const PENALTY_SPREAD_PER_SD = 0.05;

type OcKnowledge = "passingKnowledge" | "rushingKnowledge";
type DcKnowledge =
	| "passRushKnowledge"
	| "coverageKnowledge"
	| "runDefenseKnowledge";

const PASSING = ["passingKnowledge"] as const;
const RUSHING = ["rushingKnowledge"] as const;

// The knowledge behind each composite, where more than one counts as their mean
export const OFFENSE_OWNERS: Record<string, readonly OcKnowledge[]> = {
	passingAccuracy: PASSING,
	passingDeep: PASSING,
	passingVision: PASSING,
	catching: PASSING,
	gettingOpen: PASSING,
	passBlocking: PASSING,
	avoidingSacks: PASSING,
	rushing: RUSHING,
	runBlocking: RUSHING,
	ballSecurity: [...PASSING, ...RUSHING],
};

export const DEFENSE_OWNERS: Record<string, readonly DcKnowledge[]> = {
	passRushing: ["passRushKnowledge"],
	passCoverage: ["coverageKnowledge"],
	runStopping: ["runDefenseKnowledge"],
	tackling: ["runDefenseKnowledge"],
};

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

export const DEFENSE_POSITIONS: ReadonlySet<string> = new Set([
	"DL",
	"LB",
	"CB",
	"S",
]);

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
	blitzRate: number,
): DefenseLean => {
	const lean = DEFENSE_CALL_LEAN[defense];
	return {
		...lean,
		blitz: lean.blitz + BLITZ_LEAN_PER_BLITZ_RATE * spreads(blitzRate),
	};
};

const schemeTilt = (defense: DefenseScheme, composite: TiltedComposite) =>
	composite === SCHEME_STRENGTH[defense]
		? SCHEME_STRENGTH_TILT
		: SCHEME_WEAKNESS_TILT;

// Equal values give that value back exactly, which a sum divided by a count does not
const exactMean = <K extends string>(
	[first, ...rest]: readonly K[],
	traits: Record<K, number>,
) => {
	const base = traits[first!];
	const offsets = rest.reduce((sum, key) => sum + (traits[key] - base), 0);
	return base + offsets / (rest.length + 1);
};

const ownedFactors = <K extends string>(
	owners: Record<string, readonly K[]>,
	traits: Record<K, number>,
): Record<string, number> =>
	Object.fromEntries(
		Object.entries(owners).map(([composite, keys]) => [
			composite,
			skillFactor(exactMean(keys, traits)),
		]),
	);

export type StaffTraits = Pick<
	TeamStaff,
	"coachTraits" | "ocTraits" | "dcTraits"
>;

const compositeFactors = (
	{ ocTraits, dcTraits }: StaffTraits,
	scheme: CoachScheme | undefined,
) => {
	const factors: Record<string, number> = {
		...ownedFactors(OFFENSE_OWNERS, ocTraits),
		...ownedFactors(DEFENSE_OWNERS, dcTraits),
	};
	if (scheme) {
		for (const key of TILTED) {
			factors[key]! *= 1 + schemeTilt(scheme.defense, key);
		}
	}
	return factors;
};

const teamScheme = (
	{ coachTraits, dcTraits }: StaffTraits,
	scheme: CoachScheme,
): TeamScheme => ({
	passLean: OFFENSE_PASS_LEAN[scheme.offense],
	fourthDown: fourthDownTendency(coachTraits.aggressiveness),
	defense: defenseLean(scheme.defense, dcTraits.blitzRate),
	gameManagement: spreads(coachTraits.gameManagement),
});

export const coachGameEffects = (
	traits: StaffTraits,
	scheme: CoachScheme | undefined,
): CoachGameEffects => {
	const { ocTraits, dcTraits } = traits;
	const composites = compositeFactors(traits, scheme);
	const offenseOvr = skillFactor(exactMean(OC_SPEC.knowledge, ocTraits));
	const defenseOvr = skillFactor(exactMean(DC_SPEC.knowledge, dcTraits));
	const factors = [offenseOvr, defenseOvr, ...Object.values(composites)];
	if (scheme === undefined && factors.every((factor) => factor === 1)) {
		return NEUTRAL_GAME_EFFECTS;
	}
	return {
		scheme: scheme && teamScheme(traits, scheme),
		composites,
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
