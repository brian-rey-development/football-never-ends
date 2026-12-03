import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import { defineView } from "../util/defineView.ts";
import { getOverview } from "../core/scouting/summary.ts";

export default defineView({
	id: "scoutingReports",
	load: async ({ updateEvents }) => {
		if (
			updateEvents.has("firstRun") ||
			updateEvents.has("scoutingReport") ||
			updateEvents.has("newPhase") ||
			updateEvents.has("playerMovement")
		) {
			const t = await idb.cache.teams.get(g.get("userTid"));
			return { ...(await getOverview()), colors: t?.colors ?? [] };
		}
	},
});
