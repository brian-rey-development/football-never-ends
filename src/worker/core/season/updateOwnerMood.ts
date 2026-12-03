import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import type { OwnerMood } from "../../../common/types/messages.ts";
import {
	carryMood,
	FOOTBALL_MOOD_CAP,
	MOOD_RETAIN,
} from "../executive/owner/index.ts";
import { userSeasonMood } from "../executive/owner/index.ts";
import { getFormatted } from "../team/getFormatted.ts";

type TeamSeason = NonNullable<
	Awaited<ReturnType<typeof idb.cache.teamSeasons.indexGet>>
>;

const getInitialOwnerMood = (): OwnerMood =>
	(Reflect.get(g, "ownerMood") as OwnerMood | undefined) ?? {
		money: 0,
		playoffs: 0,
		wins: 0,
	};

// Only update owner mood if grace period is over
const isGracePeriodOver = () =>
	g.get("season") >= g.get("gracePeriodEnd") && !g.get("godMode");

const applyDeltasToTeamSeason = async (
	teamSeason: TeamSeason,
	deltas: OwnerMood,
) => {
	teamSeason.ownerMood ??= getInitialOwnerMood();
	const { ownerMood } = teamSeason;

	const carried = carryMood(ownerMood, deltas, MOOD_RETAIN, FOOTBALL_MOOD_CAP);

	if (isGracePeriodOver()) {
		// Bound only the top - can't win the game by doing only one thing, but you can lose it by neglecting one thing
		teamSeason.ownerMood = carried.mood;
		await idb.cache.teamSeasons.put(teamSeason);
	}

	return carried.cappedDeltas;
};

type OwnerMoodUpdate = {
	cappedDeltas: OwnerMood;
	deltas: OwnerMood;
};

// If auto play seasons or multi team mode, no messages - keep in sync with genMessage
const isSilent = () =>
	local.autoPlayUntil || g.get("spectator") || g.get("userTids").length > 1;

const getUserTeamSeason = () =>
	idb.cache.teamSeasons.indexGet("teamSeasonsByTidSeason", [
		g.get("userTid"),
		g.get("season"),
	]);

/**
 * Update teamSeason.ownerMood based on performance this season, only for user's team.
 *
 * This is based on three factors: regular season performance, playoff performance, and finances. Designed to be called after the playoffs end.
 *
 * @memberOf core.season
 * @return {Promise.Object} Resolves to an object containing the changes in teamSeason.ownerMood this season.
 */
const updateOwnerMood = async (): Promise<OwnerMoodUpdate | undefined> => {
	if (isSilent()) {
		return;
	}

	const t = await getFormatted({
		seasonAttrs: ["won", "playoffRoundsWon", "profit"],
		season: g.get("season"),
		tid: g.get("userTid"),
	});
	const teamSeason = t && (await getUserTeamSeason());
	if (!t || !teamSeason) {
		return;
	}

	const deltas = await userSeasonMood(teamSeason, t.seasonAttrs);
	const cappedDeltas = await applyDeltasToTeamSeason(teamSeason, deltas);

	return { cappedDeltas, deltas };
};

export default updateOwnerMood;
