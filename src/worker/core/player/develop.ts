import { clamp, last } from "@fne/kernel";
import { NOT_REAL_POSITIONS, PLAYER } from "../../../common/constants.ts";
import { POSITIONS, DEFAULT_LEVEL, ovr, potEstimator } from "@fne/football";
import { developSeason } from "./developSeason.ts";
import skills from "./skills.ts";
import type { PlayerRatings } from "@fne/football";
import type { NonEmptyArray } from "@fne/kernel";
import genWeight from "./genWeight.ts";
import { assertDefined } from "../../../common/utils.ts";
import type { DevelopmentContext } from "../executive/coach/index.ts";

// ovrs and pots have a value for every position
const getRatingByPos = (
	ratingsByPos: Record<string, number> | undefined,
	pos: string,
) => ratingsByPos![pos]!;

type PotInputs = {
	ratings: PlayerRatings;
	age: number;
	srID?: string;
	pos?: string;
	usePotEstimator?: boolean;
};

// Repeatedly simulate aging up to 29, and pick the 75th percentile max
const monteCarloPot = (inputs: PotInputs): number => {
	const { ratings, age, pos } = inputs;
	if (age >= 29) {
		return pos ? getRatingByPos(ratings.ovrs, pos) : ratings.ovr;
	}
	if (pos === undefined) {
		throw new Error("pos is required for potEstimator");
	}

	const ovr = getRatingByPos(ratings.ovrs, pos);
	const pot = potEstimator(ovr, age, pos);
	return ovr > pot ? ovr : clamp(Math.round(pot), 0, 100);
};

type DevelopablePlayer = {
	born: {
		loc: string;
		year: number;
	};
	draft: {
		ovr: number;
		pot: number;
		skills: string[];
	};
	pos?: string;
	ratings: NonEmptyArray<PlayerRatings>;
	tid: number;
	weight: number;
	srID?: string;
};

const MAX_WEIGHT_CHANGE = 10;

type Aging = {
	years: number;
	newPlayer: boolean;
	coachingLevel: number;
	context?: DevelopmentContext;
};

// (CONFUSING!) Don't increment age for existing players developing one season (i.e. newPhasePreseason) because the season is already incremented before this function is called. But in other scenarios (new league and draft picks), the season is not changing, so age should be incremented every iteration of this loop.
const ageThroughYears = (
	ratings: PlayerRatings,
	startAge: number,
	aging: Aging,
) => {
	let age = startAge;
	for (let i = 0; i < aging.years; i++) {
		if (aging.newPlayer || aging.years > 1) {
			age += 1;
		}
		if (!ratings.locked) {
			developSeason(ratings, age, aging.coachingLevel, aging.context);
		}
	}
	return age;
};

type Derived = { ovrs: Record<string, number>; pos: string | undefined };

// A player can never have KR or PR as his main position
const computeOvrs = (ratings: PlayerRatings): Derived => {
	const ovrs: Record<string, number> = {};
	let pos: string | undefined;
	let maxOvr = -Infinity;
	for (const pos2 of POSITIONS) {
		ovrs[pos2] = ovr(ratings, pos2);
		if (!NOT_REAL_POSITIONS.has(pos2) && ovrs[pos2] > maxOvr) {
			pos = pos2;
			maxOvr = ovrs[pos2];
		}
	}
	return { ovrs, pos };
};

const computePots = (ratings: PlayerRatings, age: number, srID?: string) => {
	const pots: Record<string, number> = {};
	for (const pos of POSITIONS) {
		pots[pos] = monteCarloPot({ ratings, age, srID, pos });
	}
	return pots;
};

const updateOvrsAndPots = (
	p: DevelopablePlayer,
	ratings: PlayerRatings,
	age: number,
	skipPot: boolean,
) => {
	const derived = computeOvrs(ratings);
	ratings.ovrs = derived.ovrs;
	if (!skipPot) {
		ratings.pots = computePots(ratings, age, p.srID);
	}

	assertDefined(derived.pos);
	const pos = typeof p.pos === "string" ? p.pos : derived.pos;
	ratings.ovr = getRatingByPos(ratings.ovrs, pos);
	ratings.pot = getRatingByPos(ratings.pots, pos);
	ratings.pos = pos;
};

const updateWeight = (p: DevelopablePlayer, ratings: PlayerRatings) => {
	const newWeight = genWeight(ratings.hgt, ratings.stre, ratings.pos);
	if (p.ratings.length <= 1) {
		p.weight = newWeight;
		return;
	}

	// Not a new player? Don't adjust too much.
	const oldWeight = p.weight;
	if (newWeight - oldWeight > MAX_WEIGHT_CHANGE) {
		p.weight = oldWeight + MAX_WEIGHT_CHANGE;
	} else if (newWeight - oldWeight < -MAX_WEIGHT_CHANGE) {
		p.weight = oldWeight - MAX_WEIGHT_CHANGE;
	} else {
		p.weight = newWeight;
	}
};

const syncDraftProspect = (
	p: DevelopablePlayer,
	ratings: PlayerRatings,
	skipPot: boolean,
) => {
	if (p.tid !== PLAYER.UNDRAFTED) {
		return;
	}

	p.draft.ovr = ratings.ovr;

	if (!skipPot) {
		p.draft.pot = ratings.pot;
	}

	p.draft.skills = ratings.skills;
};

type Refresh = { age: number; years: number; skipPot: boolean };

// years===0 condition is so editing locked player in God Mode will update ovr and pot. Run these even for players developing 0 seasons
const refreshDerived = (
	p: DevelopablePlayer,
	ratings: PlayerRatings,
	{ age, years, skipPot }: Refresh,
) => {
	if (!ratings.locked || years === 0) {
		updateOvrsAndPots(p, ratings, age, skipPot);
	}
	if (!ratings.locked && years > 0) {
		updateWeight(p, ratings);
	}
	ratings.skills = skills(ratings);
	syncDraftProspect(p, ratings, skipPot);
};

/**
 * Develop (increase/decrease) player's ratings. This operates on whatever the last row of p.ratings is.
 *
 * Make sure to call updateValues after this! Otherwise, player values will be out of sync.
 *
 * skipPot is only for making testing or core/debug faster. context is football only: the team's head coach and training plan. Missing means the budget coaching level alone.
 *
 * @memberOf core.player
 * @param {Object} p Player object.
 * @param {number=} years Number of years to develop (default 1).
 * @param {boolean=} newPlayer Generating a new player? (default false). If true, then the player's age is also updated based on years.
 * @param {number=} coachingLevel
 * @return {Object} Updated player object.
 */
const develop = (
	p: DevelopablePlayer,
	years: number = 1,
	newPlayer: boolean = false,
	coachingLevel: number = DEFAULT_LEVEL,
	skipPot: boolean = false,
	context?: DevelopmentContext,
) => {
	const ratings = last(p.ratings);
	const aging = { years, newPlayer, coachingLevel, context };
	const age = ageThroughYears(ratings, ratings.season - p.born.year, aging);

	refreshDerived(p, ratings, { age, years, skipPot });
	if (newPlayer) {
		p.born.year -= years;
	}
};

export default develop;
