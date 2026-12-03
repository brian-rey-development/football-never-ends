import { PHASE } from "../../common/constants.ts";
import g from "../util/g.ts";
import { defineView } from "../util/defineView.ts";
import { getPlayers } from "./playerRatings.ts";
import addFirstNameShort from "../util/addFirstNameShort.ts";
import { idb } from "../db/idb.ts";
import { getActualPlayThroughInjuries } from "../core/game/playThroughInjuries.ts";
import { actualPhase } from "../util/actualPhase.ts";
import type { RouteParams } from "@fne/contract";
import { validateTeam } from "../util/processInputs.ts";
import { validateSeason } from "../util/processInputs.ts";

const processInputs = (params: RouteParams<"injuries">) => {
	let season: number | "current";

	if (params.season && params.season !== "current") {
		season = validateSeason(params.season);
	} else {
		season = "current";
	}

	return {
		season,
		team: validateTeam(params.team, ["all", "playoffs", "watch"]),
	};
};

export default defineView({
	id: "injuries",
	processInputs,
	load: async ({ inputs, updateEvents, prevInputs }) => {
		if (
			updateEvents.has("firstRun") ||
			((inputs.season === g.get("season") || inputs.season === "current") &&
				(updateEvents.has("gameSim") || updateEvents.has("playerMovement"))) ||
			(updateEvents.has("newPhase") && g.get("phase") === PHASE.PRESEASON) ||
			inputs.season !== prevInputs?.season ||
			inputs.team !== prevInputs?.team
		) {
			const stats = ["gp", "keyStats"] as const;

			const players = await getPlayers(
				inputs.season === "current" ? g.get("season") : inputs.season,
				inputs.team,
				["injury", "injuries"],
				// Football shows scouted ranges only, so the true ratings never reach the page
				["ovrRange", "potRange"],
				[...stats, "jerseyNumber"],
			);

			const injuries = [];
			for (const p of players) {
				if (inputs.season === "current") {
					if (p.injury.gamesRemaining > 0) {
						const injury = p.injuries.at(-1);
						injuries.push({
							...p,
							type: p.injury.type,
							games: p.injury.gamesRemaining,
							ovrDrop: injury?.ovrDrop,
							potDrop: injury?.potDrop,
							severity: injury?.severity,
							playingThrough: false,
						});
					}
				} else {
					for (const injury of p.injuries) {
						if (injury.season === inputs.season) {
							injuries.push({
								...p,
								type: injury.type,
								games: injury.games,
								ovrDrop: injury.ovrDrop,
								potDrop: injury.potDrop,
								severity: injury.severity,
								playingThrough: false,
							});
						}
					}
				}
			}

			if (inputs.season === "current") {
				const teams = await idb.cache.teams.getAll();
				const playingThrough: Record<number, number> = {};
				const index = actualPhase() === PHASE.PLAYOFFS ? 1 : 0;
				for (const t of teams) {
					if (t.disabled) {
						continue;
					}

					playingThrough[t.tid] = getActualPlayThroughInjuries(t)[index];
				}

				for (const injury of injuries) {
					const cutoff = playingThrough[injury.tid];
					if (cutoff !== undefined && injury.games <= cutoff) {
						injury.playingThrough = true;
					}
				}
			}

			return {
				team: inputs.team,
				injuries: addFirstNameShort(injuries),
				season: inputs.season,
				stats,
			};
		}
	},
});
