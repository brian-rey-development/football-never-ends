import { POSITION_COUNTS, type FootballRoster } from "@fne/football";
import type { PlayerRatings } from "@fne/football";
import type { RatingsEstimate } from "@fne/football/scouting";
import type { Player } from "../../../common/types/player.ts";
import { canReleasePlayers } from "../../../common/transactionPhases.ts";
import { scoutedTeamRating } from "../../core/team/scoutedRating.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import { getSlots, salaryCapInfo } from "./league.ts";
import { rosterRow } from "./players.ts";
import { statColumnsFor } from "./stats.ts";
import { loadUserScoutingLevel } from "../../core/scouting/estimate/levels.ts";
import { getUserEstimate } from "../../core/scouting/estimate/levels.ts";
import getPayroll from "../../core/team/getPayroll.ts";

type Estimated = { p: Player; row: PlayerRatings; e: RatingsEstimate };

const teamRating = (estimated: readonly Estimated[]) =>
	scoutedTeamRating(
		estimated.map(({ p, row, e }) => ({
			injury: p.injury,
			ratings: { ovr: e.ovr, ovrRange: e.ovrRange, ovrs: e.ovrs, pos: row.pos },
		})),
	);

const releaseAllowed = (tid: number, rosterSize: number) =>
	tid === g.get("userTid") &&
	canReleasePlayers({
		gameOver: g.get("gameOver"),
		minRosterSize: g.get("minRosterSize"),
		numPlayersOnRoster: rosterSize,
		numPlayersToRelease: 1,
		otherTeamsWantToHire: g.get("otherTeamsWantToHire"),
		phase: g.get("phase"),
	});

const estimateAll = async (tid: number): Promise<Estimated[]> => {
	await loadUserScoutingLevel();
	const players = await idb.cache.players.indexGetAll("playersByTid", tid);
	return players.map((p) => {
		const row = p.ratings.at(-1) as PlayerRatings;
		return { p, row, e: getUserEstimate(p, row) };
	});
};

// The current roster only: past seasons have no contracts, estimates or actions to show
export const getFootballRoster = async (
	tid: number,
	playThroughInjuries: [number, number],
): Promise<FootballRoster> => {
	const estimated = await estimateAll(tid);
	const players = estimated.map(({ p, e }) => rosterRow(p, e));
	const own = tid === g.get("userTid") && !g.get("spectator");
	return {
		players,
		slots: await getSlots(tid, players),
		statColumns: Object.fromEntries(
			Object.keys(POSITION_COUNTS).map((pos) => [pos, statColumnsFor(pos)]),
		),
		cap: salaryCapInfo(await getPayroll(tid)),
		teamRating: teamRating(estimated),
		medical: {
			regular: playThroughInjuries[0],
			playoffs: playThroughInjuries[1],
		},
		maxRosterSize: g.get("maxRosterSize"),
		own,
		canRelease: own && releaseAllowed(tid, players.length),
	};
};
