import type { Team } from "../../../common/types/team.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";

// The smallest market leaves this share of the cap unspent and the largest none, which is how a big market spends a little more under a hard cap
export const MARKET_RESERVE_MAX = 0.005;

// A free agent listens to the largest market a little more often than to the smallest. This is half the gap in the chance that a team sits out a day of free agency.
export const MARKET_SKIP_SPREAD = 0.02;

// Minimum contract players do not fill the last spots of a roster. Below that they sign whatever the payroll, so their cost is kept free when a larger deal is weighed.
export const ROSTER_SPOTS_KEPT_FREE = 2;

export const rosterFillTarget = () =>
	g.get("maxRosterSize") - ROSTER_SPOTS_KEPT_FREE;

// What a football front office knows about its own club when it weighs a signing. Other sports never build one.
export type ClubSituation = {
	strategy: Team["strategy"];
	// 0 for the largest market and 1 for the smallest
	marketPosition: number;
	marketReserve: number;
};

export const marketPositionOf = (popRank: number, numTeams: number) =>
	numTeams <= 1 ? 0 : (popRank - 1) / (numTeams - 1);

export const marketReserveOf = (marketPosition: number) =>
	MARKET_RESERVE_MAX * marketPosition;

export const marketSkipShift = (marketPosition: number) =>
	MARKET_SKIP_SPREAD * (2 * marketPosition - 1);

// The cost of filling the roster with minimum contracts after one more signing
export const fillReserveOf = (rosterSize: number) =>
	g.get("minContract") * Math.max(0, rosterFillTarget() - (rosterSize + 1));

export const loadClubSituations = async (): Promise<
	Map<number, ClubSituation>
> => {
	const situations = new Map<number, ClubSituation>();
	const teams = (await idb.cache.teams.getAll()).filter((t) => !t.disabled);
	const popRanks = helpers.getPopRanks(teams);
	teams.forEach((t, i) => {
		const marketPosition = marketPositionOf(popRanks[i]!, teams.length);
		situations.set(t.tid, {
			strategy: t.strategy,
			marketPosition,
			marketReserve: marketReserveOf(marketPosition),
		});
	});
	return situations;
};
