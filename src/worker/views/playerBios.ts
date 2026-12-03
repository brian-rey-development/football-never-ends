import { PHASE, PLAYER } from "../../common/constants.ts";
import g from "../util/g.ts";
import { defineView } from "../util/defineView.ts";
import { getPlayers } from "./playerRatings.ts";
import { idb } from "../db/idb.ts";
import addFirstNameShort from "../util/addFirstNameShort.ts";
import { processInputs } from "./playerRatings.ts";
import { getStarterOvrs } from "./footballRoster/league.ts";
import moodInfos from "../core/player/moodInfos.ts";

// Football shows scouted ability as a range, so it needs the scouts' interval too
const scoutedRanges = ["ovrRange", "potRange"] as const;

export default defineView({
	id: "playerBios",
	processInputs,
	load: async ({ inputs, updateEvents, prevInputs }) => {
		if (
			updateEvents.has("firstRun") ||
			(inputs.season === g.get("season") &&
				(updateEvents.has("gameSim") || updateEvents.has("playerMovement"))) ||
			(updateEvents.has("newPhase") && g.get("phase") === PHASE.PRESEASON) ||
			inputs.season !== prevInputs?.season ||
			inputs.team !== prevInputs?.team
		) {
			const stats = ["keyStats"] as const;

			const playersWithoutMood = addFirstNameShort(
				await getPlayers(
					inputs.season,
					inputs.team,
					// name is for the mood popover
					["born", "college", "hgt", "weight", "draft", "experience", "name"],
					["ovr", "pot", ...scoutedRanges],
					[...stats, "jerseyNumber"],
				),
			);

			// No mood for retired players
			const players = [];
			for (const p of playersWithoutMood) {
				const p2 =
					p.tid !== PLAYER.RETIRED
						? await idb.cache.players.get(p.pid)
						: undefined;
				if (p2) {
					players.push({ ...p, mood: await moodInfos(p2) });
				} else {
					players.push(p);
				}
			}

			return {
				team: inputs.team,
				season: inputs.season,
				players,
				stats,
				starterOvrs: await getStarterOvrs(),
			};
		}
	},
});
