import { mean, populationSd } from "@fne/kernel";
import type {
	CoachArchetype,
	TrainingFocus,
	TrainingIntensity,
	TrainingPlan,
} from "../../../../common/executiveTypes.ts";
import type { Position, RatingKey } from "@fne/football";
import {
	ATTRIBUTE_CENTER,
	ATTRIBUTE_SPREAD,
} from "../kernel/attributes/engine.ts";
import type { TeamStaff } from "../kernel/staffContext.ts";
import { DEFENSE_POSITIONS, type StaffTraits } from "./effects.ts";

export const TRAINING_FOCI = [
	"balanced",
	"passing",
	"rushing",
	"blocking",
	"passRush",
	"runDefense",
	"coverage",
	"conditioning",
	"kicking",
] as const satisfies readonly TrainingFocus[];

export const TRAINING_INTENSITIES = [
	"light",
	"normal",
	"hard",
] as const satisfies readonly TrainingIntensity[];

export const NEUTRAL_PLAN: TrainingPlan = {
	focus: "balanced",
	intensity: "normal",
};

export const FOCUS_RATINGS: Record<TrainingFocus, readonly RatingKey[]> = {
	balanced: [],
	passing: ["thv", "thp", "tha"],
	rushing: ["bsc", "elu"],
	blocking: ["rbk", "pbk"],
	passRush: ["prs"],
	runDefense: ["rns", "tck"],
	coverage: ["pcv", "spd"],
	conditioning: ["endu", "stre", "spd"],
	kicking: ["kpw", "kac", "ppw", "pac"],
};

// Ratings that develop each season, every football rating but height
export const DEVELOPED_RATING_COUNT = 20;

// A focus rating grows a quarter faster than it would, a size that is felt over a career without letting a team turn one position group into a factory
export const FOCUS_BOOST = 0.25;

// One standard deviation of coach development skill, a third of the budget coaching range of 0.09, so a great coach is worth as much as a big spending gap
export const COACH_DEV_SCALE = 0.03;

export const INTENSITY_DEVELOPMENT: Record<TrainingIntensity, number> = {
	light: -0.02,
	normal: 0,
	hard: 0.03,
};

// Hard camps are paid for in the body, light ones spare it
export const INTENSITY_INJURY: Record<TrainingIntensity, number> = {
	light: 0.9,
	normal: 1,
	hard: 1.15,
};

// Growth the other ratings give up so the focus does not add development in total. With n focus ratings out of N and equal growth everywhere, n * (1 + boost) + (N - n) * (1 - cost) = N gives cost = n * boost / (N - n).
export const focusCost = (focusCount: number) =>
	focusCount === 0
		? 0
		: (FOCUS_BOOST * focusCount) / (DEVELOPED_RATING_COUNT - focusCount);

export const developmentEffect = (
	development: number,
	intensity: TrainingIntensity,
) =>
	(COACH_DEV_SCALE * (development - ATTRIBUTE_CENTER)) / ATTRIBUTE_SPREAD +
	INTENSITY_DEVELOPMENT[intensity];

export const injuryFactor = (plan: TrainingPlan) =>
	INTENSITY_INJURY[plan.intensity];

// Computed once per team per season. Every number is the old behavior when the coach is average and the plan is balanced at normal intensity.
export type DevelopmentContext = {
	effectBonus: number;
	focusKeys: ReadonlySet<string>;
	focusGain: number;
	otherGain: number;
};

export const developmentContext = (
	development: number,
	plan: TrainingPlan,
): DevelopmentContext | undefined => {
	const effectBonus = developmentEffect(development, plan.intensity);
	const keys = FOCUS_RATINGS[plan.focus];
	if (effectBonus === 0 && keys.length === 0) {
		return undefined;
	}
	return {
		effectBonus,
		focusKeys: new Set(keys),
		focusGain: 1 + FOCUS_BOOST,
		otherGain: 1 - focusCost(keys.length),
	};
};

// One context per team season for a player, picked by who develops his position
export type TeamDevelopment = (pos: string) => DevelopmentContext | undefined;

// Quarterbacks learn from the offensive coordinator, the defense from the defensive one and everyone else from the head coach
export const teamDevelopment = (
	{ coachTraits, ocTraits, dcTraits }: StaffTraits,
	plan: TrainingPlan,
): TeamDevelopment => {
	const quarterbacks = developmentContext(ocTraits.qbDevelopment, plan);
	const defense = developmentContext(dcTraits.playerDevelopment, plan);
	const others = developmentContext(coachTraits.development, plan);
	return (pos) => {
		if (pos === "QB") {
			return quarterbacks;
		}
		return DEFENSE_POSITIONS.has(pos) ? defense : others;
	};
};

const INTENSITY_BY_ARCHETYPE: Partial<
	Record<CoachArchetype, TrainingIntensity>
> = {
	teacher: "hard",
	motivator: "hard",
	gameManager: "light",
};

export const defaultPlan = (
	archetype: CoachArchetype | undefined,
): TrainingPlan => ({
	focus: "balanced",
	intensity: (archetype && INTENSITY_BY_ARCHETYPE[archetype]) ?? "normal",
});

// A scheme is only set when the league lets traits act, so without one a team trains as it always did
export const effectivePlan = (
	t: { training?: TrainingPlan },
	staff: TeamStaff,
): TrainingPlan =>
	t.training ??
	(staff.scheme ? defaultPlan(staff.coach?.archetype) : NEUTRAL_PLAN);

type FocusGroup = Exclude<
	TrainingFocus,
	"balanced" | "conditioning" | "kicking"
>;

// The starters a focus leans on, as position and how many of them play. Conditioning and kicking are left to the user, since a weak kicker is rarely a development problem.
const GROUP_STARTERS: Record<
	FocusGroup,
	readonly (readonly [Position, number])[]
> = {
	passing: [["QB", 1]],
	rushing: [["RB", 1]],
	blocking: [["OL", 5]],
	passRush: [["DL", 4]],
	runDefense: [["LB", 3]],
	coverage: [
		["CB", 3],
		["S", 2],
	],
};

const GROUPS = Object.keys(GROUP_STARTERS) as FocusGroup[];

export type RosterPlayer = { pos: string; ovr: number };

const meanOfBest = (ovrs: number[], count: number) => {
	const best = ovrs.toSorted((a, b) => b - a).slice(0, count);
	return best.reduce((sum, ovr) => sum + ovr, 0) / count;
};

const groupStrength = (roster: readonly RosterPlayer[], group: FocusGroup) => {
	let total = 0;
	let slots = 0;
	for (const [pos, count] of GROUP_STARTERS[group]) {
		const ovrs = roster.filter((p) => p.pos === pos).map((p) => p.ovr);
		total += ovrs.length === 0 ? 0 : meanOfBest(ovrs, count) * count;
		slots += count;
	}
	return total / slots;
};

const standardize = (values: readonly number[]) => {
	const center = mean(values) ?? Number.NaN;
	const sd = populationSd(values) || 1;
	return values.map((v) => (v - center) / sd);
};

// The group where each team is furthest below the league, as standard deviations of that group, so a thin group of one quarterback and a deep group of five linemen weigh the same
export const weakestFocusByTeam = (
	rosters: ReadonlyMap<number, readonly RosterPlayer[]>,
): Map<number, TrainingFocus> => {
	const tids = [...rosters.keys()];
	const zByGroup = GROUPS.map((group) =>
		standardize(tids.map((tid) => groupStrength(rosters.get(tid)!, group))),
	);
	return new Map(
		tids.map((tid, i) => {
			let weakest = 0;
			for (let k = 1; k < GROUPS.length; k++) {
				if (zByGroup[k]![i]! < zByGroup[weakest]![i]!) {
					weakest = k;
				}
			}
			return [tid, GROUPS[weakest]!];
		}),
	);
};

export const aiPlan = (
	focus: TrainingFocus | undefined,
	archetype: CoachArchetype | undefined,
): TrainingPlan => ({
	focus: focus ?? "balanced",
	intensity: defaultPlan(archetype).intensity,
});

export const isTrainingPlan = (value: unknown): value is TrainingPlan => {
	if (typeof value !== "object" || value === null) {
		return false;
	}
	const { focus, intensity } = value as Record<string, unknown>;
	return (
		(TRAINING_FOCI as readonly unknown[]).includes(focus) &&
		(TRAINING_INTENSITIES as readonly unknown[]).includes(intensity)
	);
};
