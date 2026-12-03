import { PHASE } from "../../common/constants.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import { defineView } from "../util/defineView.ts";
import addFirstNameShort from "../util/addFirstNameShort.ts";
import { validateSeasonOnly } from "../util/processInputs.ts";
import { formatAll } from "../core/player/format/index.ts";

// Football shows scouted ability as a range, so it needs the scouts' interval too
const scoutedRanges = ["ovrRange", "potRange"] as const;

export default defineView({
	id: "exportPlayers",
	processInputs: validateSeasonOnly,
	load: async ({ inputs: { season }, updateEvents, prevInputs }) => {
		if (
			updateEvents.has("firstRun") ||
			(updateEvents.has("newPhase") && g.get("phase") === PHASE.PRESEASON) ||
			season !== prevInputs?.season
		) {
			const playersAll = await idb.merged.players.getAll(
				g.get("season") === season
					? { nonRetired: true }
					: { activeSeason: season },
			);

			const players = addFirstNameShort(
				await formatAll(playersAll, {
					attrs: [
						"pid",
						"firstName",
						"lastName",
						"age",
						"injury",
						"watch",
						"tid",
						"abbrev",
						"jerseyNumber",
					],
					ratings: ["ovr", "pot", "skills", "pos", ...scoutedRanges],
					season,
					fuzz: true,
				}),
			);

			return {
				players,
				season,
			};
		}
	},
});
