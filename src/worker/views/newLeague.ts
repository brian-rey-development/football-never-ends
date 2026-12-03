import { idb } from "../db/idb.ts";
import { defineView } from "../util/defineView.ts";
import type {
	NewLeagueSettings,
	Settings,
} from "../../common/settingsTypes.ts";
import { getSettingsFromGameAttributes } from "./settings.ts";
import { unwrapGameAttribute } from "../../common/unwrapGameAttribute.ts";
import { newLeagueGodModeLimits } from "../util/newLeagueGodModeLimits.ts";
import { getNewLeagueLid } from "../util/getNewLeagueLid.ts";
import { defaultGameAttributes } from "../../common/defaultGameAttributes.ts";
import type { RouteParams } from "@fne/contract";
import { getMetaAttribute } from "../db/metaAttributes.ts";

const processInputs = (params: RouteParams<"newLeague">) => {
	let type: "custom" | "random" = "custom";
	let lid;
	if (params.x === "random") {
		type = "random";
	} else if (params.x !== undefined) {
		lid = Number.parseInt(params.x);
		if (Number.isNaN(lid)) {
			lid = undefined;
		}
		type = "custom";
	}

	return {
		lid,
		type,
	};
};

export const getDefaultSettings = (): NewLeagueSettings =>
	getSettingsFromGameAttributes((key) =>
		unwrapGameAttribute(defaultGameAttributes, key),
	);

// The settings the page for defaults has on top of a new league's
const SETTINGS_PAGE_KEYS: Record<
	Exclude<keyof Settings, keyof NewLeagueSettings>,
	true
> = { confs: true, numActiveTeams: true };

// Overrides saved before a setting was removed would carry that key into new leagues, so only the keys the game still has pass
export const getDefaultSettingsOverrides = async () => {
	const overrides = await getMetaAttribute("defaultSettingsOverrides");
	if (!overrides) {
		return undefined;
	}
	const known = new Set([
		...Object.keys(getDefaultSettings()),
		...Object.keys(SETTINGS_PAGE_KEYS),
	]);
	return Object.fromEntries(
		Object.entries(overrides).filter(([key]) => known.has(key)),
	) as Partial<Settings>;
};

export const getRealTeamInfo = async () => {
	const realTeamInfo = await getMetaAttribute("realTeamInfo");

	return realTeamInfo;
};

export default defineView({
	id: "newLeague",
	processInputs,
	load: async ({ inputs: { lid, type } }) => {
		const godModeLimits = newLeagueGodModeLimits();

		const overrides = await getDefaultSettingsOverrides();

		const defaultSettings = {
			...getDefaultSettings(),
			...overrides,
		};

		if (lid !== undefined) {
			// Importing!
			const l = await idb.meta.get("leagues", lid);

			if (l) {
				return {
					lid,
					difficulty: l.difficulty,
					name: l.name,
					type,
					godModeLimits,
					defaultSettings,
				};
			}
		}

		// Find most recent league and add one to the LID
		const newLid = await getNewLeagueLid();

		return {
			lid: undefined,
			difficulty: defaultSettings.difficulty,
			name: `League ${newLid}`,
			realTeamInfo: await getRealTeamInfo(),
			type,
			godModeLimits,
			defaultSettings,
		};
	},
});
