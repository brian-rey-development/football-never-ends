import { DEFAULT_CONFS } from "../../common/nflDefaults.ts";
import goatFormula from "../util/goatFormula.ts";
import {
	getDefaultSettings,
	getDefaultSettingsOverrides,
} from "./newLeague.ts";
import { defineView } from "../util/defineView.ts";

export default defineView({
	id: "defaultNewLeagueSettings",
	load: async ({ updateEvents }) => {
		if (updateEvents.has("firstRun")) {
			const overrides = await getDefaultSettingsOverrides();

			const defaultSettings = {
				...getDefaultSettings(),
				numActiveTeams: undefined,
				goatFormula: goatFormula.DEFAULT_FORMULA,
				goatFormulaSeason: goatFormula.DEFAULT_FORMULA_SEASON,
				confs: DEFAULT_CONFS,
			};

			return {
				defaultSettings,
				overrides,
			};
		}
	},
});
