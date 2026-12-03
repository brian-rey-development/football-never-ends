import { PLAYER } from "../../../common/constants.ts";
import type { Player } from "../../../common/types/player.ts";
import { assertDefined } from "../../../common/utils.ts";
import { getValueStatsRow } from "../../core/player/checkJerseyNumberRetirement.ts";
import { getUserOvrPot } from "../../core/scouting/estimate/levels.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import type { ExtraCol, Most } from "./types.ts";

export const col = (key: ExtraCol["key"], colName: string): ExtraCol => ({
	key,
	colName,
});

export const userOvr = (p: Player, row: Player["ratings"][number]) =>
	getUserOvrPot(p, row).ovr;

export const footballProgsText =
	" Only retired players are listed, since an active player's ratings are only known through scouting.";

export const challengeNoRatingsText =
	' Because you\'re using the "no visible ratings" challenge mode, only retired players are shown here.';

// Football ratings stay scouted until a player retires, so exact rating changes only list retired players
export const progsVisible = (p: Player) => p.tid === PLAYER.RETIRED;

export const shownOvr = (most: Most) => {
	const ovr = most.extra?.ovr;
	return typeof ovr === "number" ? ovr : undefined;
};

export const playerValue = (p: Player) => {
	let sum = 0;
	for (const ps of p.stats) {
		sum += getValueStatsRow(ps);
	}

	return {
		value: sum,
	};
};

const getAbbrev = async (tid: number, season: number) => {
	const teamSeason = await idb.merged.teamSeasons.getByTidSeason(tid, season);
	if (teamSeason?.abbrev !== undefined) {
		return teamSeason.abbrev;
	}

	if (season < g.get("startingSeason")) {
		const first = await idb.merged.teamSeasons.getByTidSeason(
			tid,
			g.get("startingSeason"),
		);
		if (first?.abbrev !== undefined) {
			return first.abbrev;
		}
	}

	return g.get("teamInfoCache")[tid]?.abbrev;
};

// Should actually be using getTeamInfoBySeason
export const tidAndSeasonToAbbrev = async (most: Most) => {
	assertDefined(most.extra);
	const { tid, bestSeasonOverride, season: extraSeason } = most.extra;
	assertDefined(tid);
	const season = bestSeasonOverride ?? extraSeason;
	assertDefined(season);

	return {
		...most,
		extra: {
			...most.extra,
			tid,
			abbrev: await getAbbrev(tid, season),
		},
	};
};
