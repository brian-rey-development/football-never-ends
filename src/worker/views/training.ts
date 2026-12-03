import { loadTraining } from "../core/executive/view/index.ts";
import { defineView } from "../util/defineView.ts";
import g from "../util/g.ts";

export default defineView({
	id: "training",
	load: async () => {
		if (g.get("spectator")) {
			// https://stackoverflow.com/a/59923262/786644
			const returnValue = { errorMessage: "Your team has no training plan." };
			return returnValue;
		}
		return await loadTraining(g.get("userTid"));
	},
});
