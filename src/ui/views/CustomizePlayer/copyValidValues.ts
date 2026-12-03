import { clamp, last } from "@fne/kernel";
import { RATINGS } from "@fne/football";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import { roundContract } from "../../../common/roundContract.ts";
import { getField } from "../../../common/utils.ts";
import type { Phase } from "../../../common/types/phase.ts";
import { helpers } from "../../util/helpers.ts";
import type { FormPlayer, PlayerWithContract } from "./types.ts";

const MAX_RATING = 100;

const parseInteger = (value: unknown) => Number.parseInt(String(value));

// Allow any value, even above or below normal limits, but round and convert from M to k
export const parseContractAmount = (amount: string, minContract: number) => {
	const parsed = roundContract(
		1000 * helpers.localeParseFloat(amount),
		minContract,
	);
	if (Number.isNaN(parsed)) {
		return minContract;
	}
	return parsed;
};

const copyBasics = (source: FormPlayer, target: PlayerWithContract) => {
	for (const attr of ["hgt", "tid", "weight"] as const) {
		const val = parseInteger(source[attr]);
		if (!Number.isNaN(val)) {
			target[attr] = val;
		}
	}

	target.firstName = source.firstName;
	target.lastName = source.lastName;
	target.imgURL = source.imgURL;
	target.moodTraits = source.moodTraits;
	target.moodTraits.sort();
	target.born.loc = source.born.loc;
	target.college = source.college;
	target.face = JSON.parse(source.face);
};

const copyHallOfFame = (
	source: FormPlayer,
	target: PlayerWithContract,
	season: number,
) => {
	// HoF toggle? Need to update awards list too.
	if (target.hof !== source.hof) {
		// Always remove old entries, so there are never duplicates
		target.awards = target.awards.filter(
			(award) =>
				award.type === undefined || !award.type.includes("Hall of Fame"),
		);
		if (!target.hof && source.hof) {
			// Add to HoF
			target.awards.push({
				season,
				type: "Inducted into the Hall of Fame",
			});
		}
	}
	target.hof = source.hof;
};

const copyJerseyNumber = (source: FormPlayer, target: PlayerWithContract) => {
	if (target.jerseyNumber !== source.jerseyNumber) {
		target.jerseyNumber = source.jerseyNumber;
		if (target.jerseyNumber === "") {
			target.jerseyNumber = undefined;
		}
	}
};

const copyAge = (
	source: FormPlayer,
	target: PlayerWithContract,
	season: number,
) => {
	const age = parseInteger(source.age);
	if (Number.isNaN(age)) {
		return false;
	}
	const bornYear = season - age;
	if (bornYear === target.born.year) {
		return false;
	}
	target.born.year = bornYear;
	return true;
};

const copyPosition = (source: FormPlayer, target: PlayerWithContract) => {
	if (source.pos === undefined) {
		if (target.pos !== undefined) {
			delete target.pos;
			return true;
		}
		return false;
	}
	if (target.pos !== source.pos) {
		target.pos = source.pos;
		return true;
	}
	return false;
};

const copyDiedYear = (source: FormPlayer, target: PlayerWithContract) => {
	const diedYear = parseInteger(source.diedYear);
	if (!Number.isNaN(diedYear)) {
		target.diedYear = diedYear;
	} else {
		target.diedYear = undefined;
	}
};

const copyContract = (
	source: FormPlayer,
	target: PlayerWithContract,
	minContract: number,
	phase: Phase,
	season: number,
) => {
	target.contract.amount = parseContractAmount(
		String(source.contract.amount),
		minContract,
	);

	let exp = parseInteger(source.contract.exp);
	if (!Number.isNaN(exp)) {
		// No contracts expiring in the past
		if (exp < season) {
			exp = season;
		}

		// If current season contracts already expired, then current season can't be allowed for new contract
		if (exp === season && phase >= PHASE.RESIGN_PLAYERS) {
			exp += 1;
		}

		target.contract.exp = exp;
	}
};

const copyDraft = (source: FormPlayer, target: PlayerWithContract) => {
	const prevDraftTid = target.draft.tid;

	const draftInts = ["year", "round", "pick", "tid"] as const;
	for (const key of draftInts) {
		const int = parseInteger(source.draft[key]);
		if (!Number.isNaN(int)) {
			target.draft[key] = int;
		}
	}
	if (target.draft.tid === PLAYER.UNDRAFTED) {
		target.draft.round = 0;
		target.draft.pick = 0;
	}

	if (prevDraftTid !== target.draft.tid) {
		// dpid no longer makes sense to store, since player was drafted with a fake pick now
		delete target.draft.dpid;

		// No UI to set originalTid, yet so always change
		target.draft.originalTid = target.draft.tid;
	}
};

const copyInjury = (source: FormPlayer, target: PlayerWithContract) => {
	let gamesRemaining = parseInteger(source.injury.gamesRemaining);
	if (Number.isNaN(gamesRemaining) || gamesRemaining < 0) {
		gamesRemaining = 0;
	}
	target.injury.gamesRemaining = gamesRemaining;
	target.injury.type = source.injury.type;
};

const copyRatings = (source: FormPlayer, target: PlayerWithContract) => {
	let changed = false;
	const sourceRatings = source.ratings.at(-1)!;
	const targetRatings = last(target.ratings);
	const ratingKeys: readonly string[] = RATINGS;
	for (const rating of Object.keys(sourceRatings)) {
		if (ratingKeys.includes(rating)) {
			const val = clamp(
				parseInteger(getField(sourceRatings, rating)),
				0,
				MAX_RATING,
			);
			if (!Number.isNaN(val) && getField(targetRatings, rating) !== val) {
				Object.assign(targetRatings, { [rating]: val });
				changed = true;
			}
		} else if (rating === "locked") {
			targetRatings.locked = sourceRatings.locked;
		}
	}
	return changed;
};

const copyRelativesAndMood = (
	source: FormPlayer,
	target: PlayerWithContract,
) => {
	target.relatives = source.relatives
		.map((rel) => ({ ...rel, pid: parseInteger(rel.pid) }))
		.filter((rel) => !Number.isNaN(rel.pid));

	target.customMoodItems = source.customMoodItems?.map((row) => {
		let amount;
		if (typeof row.amount === "number") {
			amount = row.amount;
		} else {
			amount = helpers.localeParseFloat(row.amount);
		}

		if (Number.isNaN(amount)) {
			amount = 0;
		}

		return {
			...row,
			amount,
		};
	});
	if (target.customMoodItems && target.customMoodItems.length === 0) {
		delete target.customMoodItems;
	}
};

export const copyValidValues = (
	source: FormPlayer,
	target: PlayerWithContract,
	minContract: number,
	phase: Phase,
	season: number,
) => {
	copyBasics(source, target);
	copyHallOfFame(source, target, season);
	copyJerseyNumber(source, target);

	// Always recompute for a new player
	let recomputePosOvrPot = target.pid === undefined;
	recomputePosOvrPot = copyAge(source, target, season) || recomputePosOvrPot;
	recomputePosOvrPot = copyPosition(source, target) || recomputePosOvrPot;

	copyDiedYear(source, target);
	copyContract(source, target, minContract, phase, season);
	copyDraft(source, target);
	copyInjury(source, target);
	recomputePosOvrPot = copyRatings(source, target) || recomputePosOvrPot;
	copyRelativesAndMood(source, target);

	return recomputePosOvrPot;
};
