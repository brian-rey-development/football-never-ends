import { getUserEstimate } from "../scouting/estimate/levels.ts";
import g from "../../util/g.ts";
import type { PlayerRatings } from "@fne/football";
import type { PlayerWithoutKey } from "../../../common/types/player.ts";
import valueCombineOvrPot from "./valueCombineOvrPot.ts";
import { last } from "@fne/kernel";

const getPerceivedOvrPot = (
	p: PlayerWithoutKey,
	ratings: PlayerRatings,
	{ fuzz }: { fuzz?: boolean },
) => {
	if (fuzz) {
		return getUserEstimate(p, ratings, { ovrs: false, intervals: false });
	}

	return ratings;
};

/**
 * Returns a numeric value for a given player, representing is general worth to a typical team
 * (i.e. ignoring how well he fits in with his teammates and the team's strategy/finances). It
 * is similar in scale to the overall and potential ratings of players (0-100), but it is based
 * on stats in addition to ratings. The main components are:
 *
 * 1. Recent stats: Avg of last 2 seasons' PER if min > 2000. Otherwise, scale by min / 2000 and
 *     use ratings to estimate the rest.
 * 2. Potential for improvement (or risk for decline): Based on age and potential rating.
 *
 * @memberOf core.player
 * @param {Object} p Player object.
 * @param {Object=} options Object containing several optional options:
 *     noPot: When true, don't include potential in the value calculation (useful for roster
 *         ordering and game simulation). Default false.
 *     fuzz: When true, use the user's team's estimate of the ratings (useful for roster
 *         ordering, draft prospect ordering). Default false.
 * @return {number} Value of the player, usually between 50 and 100 like overall and potential
 *     ratings.
 */
const value = (
	p: PlayerWithoutKey,
	options: {
		fuzz?: boolean;
		noPot?: boolean;
		ovrMean: number;
		ovrStd: number;
	},
): number => {
	// Current values, as estimated by whoever is doing the valuing
	const perceived = getPerceivedOvrPot(p, last(p.ratings), options);
	return valueFromOvrPot(p, perceived, options);
};

const DEFAULT_OVR_MEAN = 48;
const DEFAULT_OVR_STD = 11;

// Normalize ovr/pot, these are values for a typical random players league
const normalizeRating = (
	rating: number,
	options: { ovrMean: number; ovrStd: number },
) => {
	if (options.ovrStd > 0) {
		return (
			((rating - options.ovrMean) / options.ovrStd) * DEFAULT_OVR_STD +
			DEFAULT_OVR_MEAN
		);
	}

	return rating - options.ovrMean + DEFAULT_OVR_MEAN;
};

const getValueAge = (p: PlayerWithoutKey) => {
	if (p.draft.year > g.get("season")) {
		// Draft prospect
		return p.draft.year - p.born.year;
	}

	return g.get("season") - p.born.year;
};

const POSITION_VALUE_FACTOR: Record<string, number> = {
	QB: 1.1,
	K: 0.7,
	P: 0.7,
};

// For callers that already estimated ovr and pot, so one estimate can feed both value and valueNoPot
export const valueFromOvrPot = (
	p: PlayerWithoutKey,
	perceived: { ovr: number; pot: number },
	options: { noPot?: boolean; ovrMean: number; ovrStd: number },
): number => {
	const factor = POSITION_VALUE_FACTOR[last(p.ratings).pos] ?? 1;
	const current = normalizeRating(perceived.ovr, options) * factor;
	const pot = normalizeRating(perceived.pot, options) * factor;

	// Short circuit if we don't care about potential
	if (options.noPot) {
		return current;
	}

	// If performance is already exceeding predicted potential, just use that. Otherwise, combine based on age
	const potential = current >= pot ? current : pot;
	const combined = valueCombineOvrPot(current, potential, getValueAge(p));

	return combined < 0 ? Number.MIN_VALUE : combined;
};

export default value;
