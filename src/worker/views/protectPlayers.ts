import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import { idb } from "../db/idb.ts";
import addFirstNameShort from "../util/addFirstNameShort.ts";
import { defineView } from "../util/defineView.ts";
import { formatAll } from "../core/player/format/index.ts";

// Football shows scouted ability as a range, so it needs the scouts' interval too
const scoutedRanges = ["ovrRange", "potRange"] as const;

export default defineView({
	id: "protectPlayers",
	load: async () => {
		const expansionDraft = g.get("expansionDraft");
		if (expansionDraft.phase === "setup") {
			// https://stackoverflow.com/a/59923262/786644
			const returnValue = {
				redirectUrl: helpers.leagueUrl(["expansion_draft"]),
			};
			return returnValue;
		} else if (expansionDraft.phase === "draft") {
			// https://stackoverflow.com/a/59923262/786644
			const returnValue = {
				redirectUrl: helpers.leagueUrl(["draft"]),
			};
			return returnValue;
		} else if (
			expansionDraft.phase === "protection" &&
			expansionDraft.allowSwitchTeam
		) {
			// https://stackoverflow.com/a/59923262/786644
			const returnValue = {
				redirectUrl: helpers.leagueUrl(["new_team"]),
			};
			return returnValue;
		}

		const stats = ["yearsWithTeam", "gp", "keyStats", "av"] as const;

		const expansionTeam = expansionDraft.expansionTids.includes(
			g.get("userTid"),
		);

		// If the user's team is not an expansion team, show its players
		const players = expansionTeam
			? []
			: addFirstNameShort(
					await formatAll(
						await idb.cache.players.indexGetAll(
							"playersByTid",
							g.get("userTid"),
						),
						{
							attrs: [
								"pid",
								"firstName",
								"lastName",
								"age",
								"injury",
								"watch",
								"contract",
								"draft",
								"latestTransaction",
								"latestTransactionSeason",
								"jerseyNumber",
							],
							ratings: ["ovr", "pot", "skills", "pos", ...scoutedRanges],
							stats,
							season: g.get("season"),
							tid: g.get("userTid"),
							showNoStats: true,
							fuzz: true,
						},
					),
				);

		return {
			expansionDraft,
			expansionTeam,
			nextPhase: g.get("nextPhase"),
			players,
			stats,
		};
	},
});
