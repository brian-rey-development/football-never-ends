import g from "../util/g.ts";
import { defineView } from "../util/defineView.ts";
import getOrCreate from "../core/allStar/getOrCreate.ts";

export default defineView({
	id: "allStar",
	load: async ({ updateEvents }) => {
		if (updateEvents.has("firstRun") || updateEvents.has("gameSim")) {
			const allStars = await getOrCreate(g.get("season"));

			return {
				allStarType: allStars?.type ?? "top",
			};
		}
	},
});
