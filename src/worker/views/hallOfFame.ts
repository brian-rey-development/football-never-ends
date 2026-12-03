import { PHASE } from "../../common/constants.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import addFirstNameShort from "../util/addFirstNameShort.ts";
import {
	extraStats,
	processPlayersHallOfFame,
} from "../util/processPlayersHallOfFame.ts";
import { defineView } from "../util/defineView.ts";
import { loadAbbrevs } from "../core/player/format/index.ts";
import { createFormatter } from "../core/player/format/index.ts";

export default defineView({
	id: "hallOfFame",
	load: async ({ updateEvents }) => {
		if (
			updateEvents.has("firstRun") ||
			(updateEvents.has("newPhase") && g.get("phase") === PHASE.DRAFT_LOTTERY)
		) {
			const stats = ["keyStats", "av"] as const;
			const formatOptions = {
				attrs: [
					"pid",
					"firstName",
					"lastName",
					"draft",
					"retiredYear",
					"statsTids",
					"awards",
				],
				ratings: ["season", "ovr", "pos"],
				stats: ["season", "abbrev", "tid", ...stats, ...extraStats],
				fuzz: true,
			} as const;
			const abbrevs = await loadAbbrevs(formatOptions);
			const formatPlayer = createFormatter(formatOptions, abbrevs);

			const players = (
				await idb.merged.players.getAll(
					{ hof: true },
					{
						map: (pRaw) => {
							const pFormatted = formatPlayer(pRaw);
							if (!pFormatted) {
								return;
							}

							const { awards, ...p } = pFormatted;
							let countMvp = 0;
							let countTitles = 0;
							for (const award of awards) {
								if (
									award.type === undefined &&
									award.numTeams === undefined &&
									award.actAs === "mvp" &&
									award.rank === 1
								) {
									countMvp += 1;
								} else if (award.type === "Won Championship") {
									countTitles += 1;
								}
							}
							return {
								...p,
								countMvp,
								countTitles,
							};
						},
					},
				)
			).filter((p) => p !== undefined);

			return {
				players: addFirstNameShort(processPlayersHallOfFame(players)),
				stats,
			};
		}
	},
});
