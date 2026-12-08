import { clamp01 } from "@fne/kernel";
import type {
	CoordinatorExecutive,
	Executive,
	OwnerTraits,
	TenureMark,
} from "../../../../common/executiveTypes.ts";
import { centered } from "../kernel/attributes/engine.ts";
import { jobRng } from "../kernel/rng.ts";
import { isCoordinator } from "../kernel/roles.ts";
import { openTenureOf } from "../kernel/tenure.ts";
import {
	fireChance,
	securityOf,
	type ExitReason,
	type ReviewSeason,
} from "../owner/jobSecurity.ts";

export type CoachReview = {
	eid: number;
	age: number;
	seasons: readonly ReviewSeason[];
	fireRoll: number;
	retireRoll: number;
	patience: OwnerTraits["patience"];
	// 0 to 1, after this season's update
	rapport: number;
	// The team's GM took over after this season's playoffs
	newGm: boolean;
};

// The NFL changes five to ten head coaches a year, retirements included
export const MAX_COACH_CHANGES = 8;
// Patience moves the owner's trigger by up to 40 percent either way
const PATIENCE_SWING = 0.4;
// Rapport at its ends moves the chance by half
const RAPPORT_SWING = 0.5;
// Below this a GM and a coach who cannot work together can end the job even when results alone would not
const LOW_RAPPORT = 0.25;
const LOW_RAPPORT_FIRE = 0.15;
// About four in ten new NFL GMs replace the head coach they inherit within the first offseason
export const NEW_GM_CHANGE = 0.4;
// Rapport scales the new GM's chance from 1.5 times at none to half at full, so 0.5 gives the base
const NEW_GM_RAPPORT_CENTER = 1.5;
// Chance to retire starts at 62 at six percent and grows three points a year
export const RETIRE_AFTER = 62;
const RETIRE_BASE = 0.06;
const RETIRE_STEP = 0.03;

export const coachRetireChance = (age: number) =>
	age < RETIRE_AFTER
		? 0
		: clamp01(RETIRE_BASE + (age - RETIRE_AFTER) * RETIRE_STEP);

const missedPlayoffs = (seasons: readonly ReviewSeason[]) =>
	(seasons.at(-1)?.playoffRoundsWon ?? 0) < 0;

const resultsChance = (review: CoachReview) => {
	const base = fireChance(review.seasons);
	const patience = 1 - PATIENCE_SWING * centered(review.patience);
	const rapport = 1 - RAPPORT_SWING * centered(review.rapport);
	const strained =
		review.seasons.length > 0 && missedPlayoffs(review.seasons)
			? LOW_RAPPORT_FIRE * clamp01((LOW_RAPPORT - review.rapport) / LOW_RAPPORT)
			: 0;
	return clamp01(base * patience * rapport + strained);
};

const newGmChance = (review: CoachReview) =>
	review.newGm
		? clamp01(NEW_GM_CHANGE * (NEW_GM_RAPPORT_CENTER - review.rapport))
		: 0;

export const coachFireChance = (review: CoachReview) =>
	1 - (1 - resultsChance(review)) * (1 - newGmChance(review));

export type CoachOutcome = {
	exits: Map<number, ExitReason>;
	// The chance each coach who stays had of being fired
	pressure: Map<number, number>;
};

type Judged = CoachReview & { chance: number; security: number };

const judge = (review: CoachReview): Judged => ({
	...review,
	chance: coachFireChance(review),
	security: securityOf(review.seasons),
});

const likeliestFirst = (a: Judged, b: Judged) =>
	b.chance - a.chance || a.security - b.security || a.eid - b.eid;

export const decideCoachExits = (
	reviews: readonly CoachReview[],
): CoachOutcome => {
	const judged = reviews.map(judge);
	const fired = judged
		.filter((review) => review.fireRoll < review.chance)
		.toSorted(likeliestFirst)
		.slice(0, MAX_COACH_CHANGES);
	const firedIds = new Set(fired.map((review) => review.eid));
	const staying = judged.filter((review) => !firedIds.has(review.eid));
	const retired = staying
		.filter((review) => review.retireRoll < coachRetireChance(review.age))
		.toSorted((a, b) => b.age - a.age || a.eid - b.eid)
		.slice(0, Math.max(0, MAX_COACH_CHANGES - fired.length));
	const retiredIds = new Set(retired.map((review) => review.eid));
	return {
		exits: new Map<number, ExitReason>([
			...fired.map((r) => [r.eid, "fired"] as const),
			...retired.map((r) => [r.eid, "retired"] as const),
		]),
		pressure: new Map(
			staying
				.filter((review) => !retiredIds.has(review.eid))
				.map((review) => [review.eid, review.chance]),
		),
	};
};

const retiredAt = <P extends CoordinatorExecutive>(
	person: P,
	at: TenureMark,
): P => ({
	...person,
	tenures: person.tenures.map((t) =>
		t.end === undefined ? { ...t, end: at, endReason: "retired" } : t,
	),
});

// Nobody judges a coordinator, but age ends the job for them as it does for a head coach, the user's coordinators included since the user does not hire them
export const coordinatorRetirements = (
	people: readonly Executive[],
	at: TenureMark,
	seed: number,
): CoordinatorExecutive[] =>
	people
		.filter(isCoordinator)
		.filter(
			(p) =>
				openTenureOf(p) !== undefined &&
				jobRng(seed, p.eid, at.season)() <
					coachRetireChance(at.season - p.born.year),
		)
		.map((p) => retiredAt(p, at));
