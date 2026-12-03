import { PLAYER } from "../../common/constants.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import { defineView } from "../util/defineView.ts";
import { groupByUnique } from "../../common/utils.ts";
import type { RouteParams } from "@fne/contract";
import helpers from "../util/helpers.ts";
import { getSeasonState, validateSeason } from "../util/processInputs.ts";
import { hasCurrentSeasonDraftHappened } from "../../common/seasons.ts";
import { draftedClass } from "./footballDraftHistory.ts";
import { getStarterOvrs } from "./footballRoster/league.ts";
import { getFormattedAll } from "../core/team/getFormatted.ts";

const processInputs = (params: RouteParams<"draftHistory">) => {
	let season: number;

	const draftAlreadyHappened = hasCurrentSeasonDraftHappened(getSeasonState());
	const currentSeason = g.get("season");

	if (
		(params.season === undefined || params.season === String(currentSeason)) &&
		!draftAlreadyHappened
	) {
		// View last season by default
		season = currentSeason - 1;
	} else {
		season = validateSeason(params.season);
	}

	if (
		season > currentSeason ||
		(season === currentSeason && !draftAlreadyHappened)
	) {
		// Future draft class
		return {
			redirectUrl: helpers.leagueUrl(["draft_scouting"]),
		};
	}

	return {
		season,
	};
};

const getDraftTeamsByTid = async (season: number) => {
	const teamsByTid = groupByUnique(
		(
			await getFormattedAll({
				attrs: ["tid"],
				seasonAttrs: ["abbrev", "imgURL", "imgURLSmall"],
				season,
			})
		).map((t) => {
			return {
				...t.seasonAttrs,
				tid: t.tid,
			};
		}),
		"tid",
	);

	// Make sure we have all teams, even if missing teamSeason
	for (const [tid, t] of g.get("teamInfoCache").entries()) {
		if (!teamsByTid[tid]) {
			teamsByTid[tid] = {
				tid,
				abbrev: t.abbrev,
				imgURL: t.imgURL,
				imgURLSmall: t.imgURLSmall,
			};
		}
	}

	return teamsByTid;
};

// Classes go back to the oldest draft among today's players, and forward to the last draft already held
const draftSeasons = async () => {
	const season = g.get("season");
	const years = (await idb.cache.players.getAll())
		.filter((p) => p.draft.round >= 1)
		.map((p) => p.draft.year);
	return {
		first: Math.min(g.get("startingSeason"), ...years),
		last: hasCurrentSeasonDraftHappened(getSeasonState()) ? season : season - 1,
	};
};

const NO_TEAMS: Awaited<ReturnType<typeof getDraftTeamsByTid>> = {};

// Also used for draftTeamHistory, which shows the same table for a different set of players
export const DRAFT_HISTORY_STATS = ["gp", "keyStats", "av"] as const;

export default defineView({
	id: "draftHistory",
	processInputs,
	load: async ({ inputs, updateEvents, prevInputs }) => {
		// Update every time because anything could change this (unless all players from class are retired), except in football, where the class estimate is costly
		if (
			!updateEvents.has("firstRun") &&
			!updateEvents.has("newPhase") &&
			!updateEvents.has("playerMovement") &&
			inputs.season === prevInputs?.season
		) {
			return;
		}

		const stats = DRAFT_HISTORY_STATS;

		const summaryStat = "av" as const;

		const playersRaw = await idb.merged.players.getAll(
			g.get("season") === inputs.season
				? // This is guaranteed to work (ignoring God Mode) because no player this season has had a chance to die or retire
					{ tid: [PLAYER.FREE_AGENT, Infinity] }
				: { draftYear: inputs.season },
			{ filter: (p) => p.draft.year === inputs.season },
		);
		return {
			players: [],
			season: inputs.season,
			stats,
			summaryStat,
			teamsByTid: NO_TEAMS,
			football: await draftedClass(playersRaw),
			draftSeasons: await draftSeasons(),
			starterOvrs: await getStarterOvrs(),
		};
	},
});
