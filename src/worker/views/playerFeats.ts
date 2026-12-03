import { idb } from "../db/idb.ts";
import type { PlayerFeat } from "../../common/types/player.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import { defineView } from "../util/defineView.ts";
import { getWatchPids } from "./news.ts";
import type { RouteParams } from "@fne/contract";
import { validateTeam } from "../util/processInputs.ts";
import { validateSeason } from "../util/processInputs.ts";
import { ALL_STAR_GAME_ABBREV, isAllStarTid } from "@fne/football";

const processInputs = (params: RouteParams<"playerFeats">) => {
	let season: number | "all";

	if (params.season && params.season !== "all") {
		season = validateSeason(params.season);
	} else {
		season = "all";
	}

	return {
		season,
		team: validateTeam(params.team, ["all", "watch"]),
	};
};

export default defineView({
	id: "playerFeats",
	processInputs,
	load: async ({ inputs, updateEvents, prevInputs }) => {
		if (
			updateEvents.has("firstRun") ||
			updateEvents.has("gameSim") ||
			inputs.team !== prevInputs?.team ||
			inputs.season !== prevInputs?.season
		) {
			const watchPids =
				inputs.team === "watch" ? await getWatchPids() : undefined;

			// Applied while reading feats, so feats that won't be shown are not all held in memory
			const filter = (feat: PlayerFeat) =>
				(typeof inputs.team !== "number" || feat.tid === inputs.team) &&
				(watchPids === undefined || watchPids.has(feat.pid)) &&
				(inputs.season === "all" || feat.season === inputs.season);

			const feats = await idb.merged.playerFeats.getAll(undefined, { filter });

			const featsProcessed = feats.map((feat) => {
				const featStats = { ...feat.stats };
				let score = feat.score;

				const overtimeText = helpers.overtimeText(
					feat.overtimes,
					feat.numPeriods,
				);
				if (overtimeText !== "") {
					score += ` (${overtimeText})`;
				}

				let type: "regularSeason" | "playoffs" | "allStar";
				if (feat.playoffs) {
					type = "playoffs";
				} else if (isAllStarTid(feat.tid)) {
					type = "allStar";
				} else {
					type = "regularSeason";
				}

				return {
					...feat,
					stats: featStats,
					score,
					abbrev:
						type === "allStar"
							? ALL_STAR_GAME_ABBREV
							: g.get("teamInfoCache")[feat.tid]?.abbrev,
					oppAbbrev:
						type === "allStar"
							? ALL_STAR_GAME_ABBREV
							: g.get("teamInfoCache")[feat.oppTid]?.abbrev,
					type,
				};
			});

			const stats = [
				"pssCmp",
				"pss",
				"pssYds",
				"pssTD",
				"rus",
				"rusYds",
				"rusTD",
				"rec",
				"recYds",
				"recTD",
				"defInt",
				"defIntTD",
				"defFmbFrc",
				"defFmbRec",
				"defFmbTD",
				"defSk",
				"defSft",
				"prTD",
				"krTD",
			];
			return {
				team: inputs.team,
				feats: featsProcessed,
				quarterLengthFactor: helpers.quarterLengthFactor(),
				season: inputs.season,
				stats,
			};
		}
	},
});
