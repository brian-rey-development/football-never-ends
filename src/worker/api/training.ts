import type { TrainingPlan } from "../../common/executiveTypes.ts";
import { idb } from "../db/idb.ts";
import { isTrainingPlan } from "../core/executive/coach/index.ts";
import g from "../util/g.ts";
import { toUI } from "../util/toUI.ts";

// Sets the user's team's plan for the next camp
export const setTrainingPlan = async (plan: TrainingPlan): Promise<void> => {
	if (!isTrainingPlan(plan)) {
		throw new Error("Invalid training plan");
	}

	const t = await idb.cache.teams.get(g.get("userTid"));
	if (!t) {
		throw new Error("Invalid tid");
	}

	t.training = { focus: plan.focus, intensity: plan.intensity };
	await idb.cache.teams.put(t);
	await toUI("realtimeUpdate", [["team"]]);
};
