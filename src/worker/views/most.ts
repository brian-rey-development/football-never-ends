import type { RouteParams } from "@fne/contract";
import type { UpdateEvent } from "../../common/types/updateEvents.ts";
import { defineView } from "../util/defineView.ts";
import { getMostXPlayers } from "./most/rank.ts";
import { buildSpec } from "./most/registry.ts";

const processInputs = (params: RouteParams<"most">) => {
	return {
		arg: params.arg,
		type: params.type,
	};
};

const shouldReload = (
	type: string,
	updateEvents: ReadonlySet<UpdateEvent>,
	prevType: string | undefined,
) =>
	updateEvents.has("firstRun") ||
	type !== prevType ||
	(type === "goat" && updateEvents.has("g.goatFormula")) ||
	(type === "goat_season" && updateEvents.has("g.goatSeasonFormula"));

export default defineView({
	id: "most",
	processInputs,
	load: async ({ inputs: { arg, type }, updateEvents, prevInputs }) => {
		// In theory should update more frequently, but the list is potentially expensive to update and rarely changes
		if (shouldReload(type, updateEvents, prevInputs?.type)) {
			const spec = await buildSpec(type, arg);
			const { players, stats } = await getMostXPlayers(spec);

			return {
				description: spec.description,
				extraCols: spec.extraCols,
				extraProps: spec.extraProps,
				players,
				stats,
				title: spec.title,
				type,
			};
		}
	},
});
