import achievement from "../util/achievement.ts";
import { defineView } from "../util/defineView.ts";

export default defineView({
	id: "achievements",
	load: async ({ updateEvents }) => {
		if (updateEvents.has("firstRun")) {
			const achievements = await achievement.getAll();

			return {
				achievements,
			};
		}
	},
});
