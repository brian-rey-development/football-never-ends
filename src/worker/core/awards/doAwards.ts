import type { Conditions } from "../../../common/types/env.ts";
import type { TeamFiltered } from "../../../common/types/team.ts";
import g from "../../util/g.ts";
import { idb } from "../../db/idb.ts";
import { processAwards } from "./processAwards.ts";
import {
	getAwardsByPlayer,
	getLeagueLeaderAwards,
	updatePlayerAwards,
} from "./awardsByPlayer.ts";
import {
	ORDER_TEAMS_SEASON_ATTRS,
	ORDER_TEAMS_STATS,
	orderTeams,
} from "../../util/orderTeams.ts";
import { leaderAwardCategories } from "../../../common/awards.ts";
import { getFormattedAll } from "../team/getFormatted.ts";

type AwardTeam = TeamFiltered<
	["tid"],
	typeof ORDER_TEAMS_SEASON_ATTRS,
	typeof ORDER_TEAMS_STATS,
	number
>;

const bestTidByGroup = async (
	teams: AwardTeam[],
	groupIds: number[],
	attr: "cid" | "did",
) => {
	const bestTids: Record<number, number> = {};
	for (const groupId of groupIds) {
		const teamsInGroup = await orderTeams(
			teams.filter((t2) => t2.seasonAttrs[attr] === groupId),
			teams,
		);
		const t = teamsInGroup[0];
		if (t) {
			bestTids[groupId] = t.tid;
		}
	}
	return bestTids;
};

const teamAwards = async (teamsUnsorted: AwardTeam[]) => {
	const teams = await orderTeams(teamsUnsorted, teamsUnsorted);
	if (!teams[0]) {
		throw new Error("No teams found");
	}

	const confIds = g.get("confs", "current").map((conf) => conf.cid);
	const bestRecordConfs = await bestTidByGroup(teams, confIds, "cid");
	const divIds = g.get("divs", "current").map((div) => div.did);
	const bestRecordDivs = await bestTidByGroup(teams, divIds, "did");

	return { bestRecord: teams[0].tid, bestRecordConfs, bestRecordDivs };
};

const NUM_PLAYERS_TO_STORE_PER_INDIVIDUAL_AWARD = 5;

const processSeasonAwards = (season: number) =>
	processAwards({
		awards: g.get("awards"),
		numPlayersPerIndividualAward: NUM_PLAYERS_TO_STORE_PER_INDIVIDUAL_AWARD,
		season,
		statOverridesByMatchup: undefined,

		// For getLeagueLeaderAwards
		extraStatRanges: ["regularSeason"],
		extraStats: leaderAwardCategories.map((row) => row.stat),
	});

const getBestRecords = async (season: number) => {
	const teams = await getFormattedAll({
		attrs: ["tid"],
		seasonAttrs: ORDER_TEAMS_SEASON_ATTRS,
		stats: ORDER_TEAMS_STATS,
		season,
		showNoStats: true,
	});
	return teamAwards(teams);
};

type RealizedAwards = Awaited<ReturnType<typeof processSeasonAwards>>;

const collectAwardsByPlayer = async (
	flatRealizedAwards: RealizedAwards["realizedAwards"][number],
	players: RealizedAwards["players"],
	season: number,
) => [
	...getAwardsByPlayer(flatRealizedAwards, players),
	...(await getLeagueLeaderAwards(players, season)),
];

const savePlayerAwards = async (
	{ players, realizedAwards }: RealizedAwards,
	season: number,
	conditions: Conditions,
) => {
	const flat = realizedAwards.flat();
	const awardsToSave = await collectAwardsByPlayer(flat, players, season);

	await updatePlayerAwards({
		awardsToDelete: [],
		awardsToSave,
		logEventInfo: {
			conditions,
		},
		season: g.get("season"),
	});
	return flat;
};

export const doAwards = async (conditions: Conditions) => {
	const season = g.get("season");
	const bestRecords = await getBestRecords(season);

	const processed = await processSeasonAwards(season);
	const flatRealizedAwards = await savePlayerAwards(
		processed,
		season,
		conditions,
	);

	await idb.cache.awards.put({
		season,
		...bestRecords,
		awards: flatRealizedAwards,
	});
};
