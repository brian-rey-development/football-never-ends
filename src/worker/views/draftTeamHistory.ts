import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import type { Player } from "../../common/types/player.ts";
import { defineView } from "../util/defineView.ts";
import type { RouteParams } from "@fne/contract";
import { validateTeam } from "../util/processInputs.ts";
import { DRAFT_HISTORY_STATS } from "./draftHistory.ts";
import { draftedClass } from "./footballDraftHistory.ts";
import { getStarterOvrs } from "./footballRoster/league.ts";

const processInputs = (params: RouteParams<"draftTeamHistory">) => {
	return {
		team: validateTeam(params.team, ["your_teams"]),
	};
};

export default defineView({
	id: "draftTeamHistory",
	processInputs,
	load: async ({ inputs, updateEvents, prevInputs }) => {
		const { team } = inputs;

		if (
			!updateEvents.has("firstRun") &&
			!updateEvents.has("newPhase") &&
			!updateEvents.has("playerMovement") &&
			team === prevInputs?.team
		) {
			return;
		}

		let filter;
		if (typeof team === "number") {
			filter = (p: Player) => p.draft.tid === team;
		} else {
			filter = (p: Player) =>
				p.draft.tid === g.get("userTid", p.draft.year + 1);
		}

		const stats = DRAFT_HISTORY_STATS;
		return {
			players: [],
			stats,
			team,
			football: await draftedClass(
				await idb.merged.players.getAll(undefined, { filter }),
			),
			starterOvrs: await getStarterOvrs(),
		};
	},
});
