import {
	createEstimator,
	exactEstimate,
	getSdContext as buildSdContext,
	getSkillVariance,
	type EstimateRequest,
	type Purpose,
	type RatingsEstimate,
	type ScoutingPlayer,
	type SdContext,
	type ScoutingWorld,
} from "@fne/football/scouting";
import { type PlayerRatings } from "@fne/football";
import g from "../../../util/g.ts";
import { userControlsTeam } from "../../../util/userControlsTeam.ts";
import { isFuzzDisabled } from "./fuzz.ts";

// The league as the estimates see it, read from the game state at each lookup so nothing is copied and nothing goes stale
export const liveWorld: ScoutingWorld = {
	get lid() {
		return g.get("lid");
	},
	get season() {
		return g.get("season");
	},
	get phase() {
		return g.get("phase");
	},
	get startingSeason() {
		return g.get("startingSeason");
	},
	get numGames() {
		return g.get("numGames");
	},
	get scoutingSeed() {
		return g.get("scoutingSeed");
	},
	get userTids() {
		return g.get("userTids");
	},
	userControlsTeam,
};

export const memoizedEstimate = createEstimator(liveWorld);

// Everything the live estimator keeps belongs to the league that was open, so closing or removing it drops all of it
export const resetScoutingState = () => memoizedEstimate.clear();

export const skillVariance = (context: SdContext) =>
	getSkillVariance(memoizedEstimate.caches.timelines, context);

export const getSdContext = (
	p: ScoutingPlayer,
	perspectiveTid: number,
	scoutingLevel: number,
	purpose: Purpose,
) => buildSdContext(p, perspectiveTid, scoutingLevel, purpose, liveWorld);

// Team `perspectiveTid`'s belief about a player's ratings, or the truth where fuzz is off (god mode and multi team mode)
export const estimateRatings = (
	p: ScoutingPlayer,
	row: PlayerRatings,
	perspectiveTid: number,
	scoutingLevel: number,
	options: EstimateRequest,
): RatingsEstimate => {
	if (!options.force && isFuzzDisabled()) {
		return exactEstimate(row);
	}
	return memoizedEstimate(p, row, perspectiveTid, scoutingLevel, options);
};
