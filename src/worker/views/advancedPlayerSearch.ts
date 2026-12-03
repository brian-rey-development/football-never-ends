import { defineView } from "../util/defineView.ts";
import type { AdvancedPlayerSearchFilter } from "../../common/advancedPlayerSearch.ts";
import type { RouteParams } from "@fne/contract";
import { validateSeason } from "../util/processInputs.ts";
import { validateSeasonType } from "../util/processInputs.ts";
import { validateStatType } from "../util/processInputs.ts";

export const processInputs = (params: RouteParams<"advancedPlayerSearch">) => {
	const singleSeason: "totals" | "singleSeason" =
		params.singleSeason === "totals" ? "totals" : "singleSeason";

	let filters: AdvancedPlayerSearchFilter[];
	try {
		const parsed: [string, string, string, string | number | null][] =
			JSON.parse(params.filters!);
		filters = parsed.map((row) => {
			// The operator and value come from the URL, so the pairing is only as valid as the link
			return {
				category: row[0],
				key: row[1],
				operator: row[2],
				value: row[3],
			} as AdvancedPlayerSearchFilter;
		});
	} catch {
		filters = [];
	}

	let showStatTypes: string[];
	try {
		showStatTypes = JSON.parse(params.showStatTypes!);
	} catch {
		showStatTypes = [];
	}

	return {
		seasonStart: validateSeason(params.seasonStart),
		seasonEnd: validateSeason(params.seasonEnd),
		singleSeason,
		playoffs: validateSeasonType(params.playoffs, "regularSeason"),
		statType: validateStatType(params.statType),
		filters,
		showStatTypes,
	};
};

export default defineView({
	id: "advancedPlayerSearch",
	processInputs,
	load: ({
		inputs: {
			seasonStart,
			seasonEnd,
			singleSeason,
			playoffs,
			statType,
			filters,
			showStatTypes,
		},
		updateEvents,
	}) => {
		if (updateEvents.has("firstRun")) {
			return {
				seasonStart,
				seasonEnd,
				singleSeason,
				playoffs,
				statType,
				filters,
				showStatTypes,
			};
		}
	},
});
