import { PLAYER } from "../../common/constants.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import type { Player } from "../../common/types/player.ts";
import { defineView, type ViewInput } from "../util/defineView.ts";
import addFirstNameShort from "../util/addFirstNameShort.ts";
import type { RouteParams } from "@fne/contract";
import { getFootballWatchList } from "./footballWatch.ts";
import { validateSeasonType, validateStatType } from "../util/processInputs.ts";
import { formatAll } from "../core/player/format/index.ts";
import moodInfo from "../core/player/moodInfo.ts";

const processInputs = (params: RouteParams<"watchList">) => {
	return {
		playoffs: validateSeasonType(params.playoffs),
		statType: validateStatType(params.statType),
	};
};

export const formatPlayersWatchList = async (
	playersAll: Player[],
	{
		playoffs,
		statType,
	}: Pick<ViewInput<typeof processInputs>, "playoffs" | "statType">,
) => {
	const stats = ["gp", "keyStats", "av"] as const;

	const players = addFirstNameShort(
		await formatAll(playersAll, {
			attrs: [
				"pid",
				"firstName",
				"lastName",
				"age",
				"ageAtDeath",
				"injury",
				"tid",
				"abbrev",
				"watch",
				"contract",
				"draft",
				"jerseyNumber",
				"note",
			],
			ratings: ["ovr", "pot", "skills", "pos"],
			stats,
			season: g.get("season"),
			seasonType: playoffs,
			fuzz: true,
			showNoStats: true,
			showRookies: true,
			showRetired: true,
			showDraftProspectRookieRatings: true,
			oldStats: true,
		}),
	);

	// Add mood to free agent contracts
	for (const p of players) {
		if (p.tid === PLAYER.FREE_AGENT) {
			const p2 = await idb.cache.players.get(p.pid);
			if (p2) {
				const mood = await moodInfo(p2, g.get("userTid"));
				p.contract.amount = mood.contractAmount / 1000;
			}
		}
	}

	return { players, stats };
};

// The football screen reads footballWatch. Notes still builds its player table from these rows
type FormattedWatchList = Awaited<ReturnType<typeof formatPlayersWatchList>>;
type WatchListRows = {
	players: FormattedWatchList["players"];
	stats: FormattedWatchList["stats"] | readonly [];
};

export default defineView({
	id: "watchList",
	processInputs,
	load: async ({ inputs, updateEvents, prevInputs }) => {
		if (
			updateEvents.has("firstRun") ||
			updateEvents.has("watchList") ||
			updateEvents.has("gameSim") ||
			updateEvents.has("playerMovement") ||
			updateEvents.has("newPhase") ||
			inputs.statType !== prevInputs?.statType ||
			inputs.playoffs !== prevInputs?.playoffs
		) {
			const playersAll = await idb.merged.players.getAll({ watch: true });
			const noRows: WatchListRows = { players: [], stats: [] };

			return {
				...noRows,
				playoffs: inputs.playoffs,
				statType: inputs.statType,
				footballWatch: await getFootballWatchList(playersAll),
			};
		}
	},
});
