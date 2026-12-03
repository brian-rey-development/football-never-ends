import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import { ensureExecutivesSafely } from "../executive/gm/index.ts";
import { ensureUserGm } from "./userGm.ts";
import gameAttributesToUI from "./gameAttributesToUI.ts";
import { getTeamInfoCache } from "../team/getTeamInfoCache.ts";
import {
	defaultGameAttributes,
	ALWAYS_WRAP,
	wrapFromStart,
} from "../../../common/defaultGameAttributes.ts";
import type { StoredGameAttribute } from "../../../common/storeDefs.ts";
import { gameAttributeHasHistory } from "../../../common/gameAttributeHasHistory.ts";
const gValues: Record<string, unknown> = g;

const ALWAYS_WRAP_KEYS: ReadonlySet<string> = new Set(ALWAYS_WRAP);

const loadStoredAttributes = async () => {
	const gameAttributes = await idb.cache.gameAttributes.getAll();

	for (const { key, value } of gameAttributes) {
		if (ALWAYS_WRAP_KEYS.has(key) && !gameAttributeHasHistory(value)) {
			// A league file or a setting can store these without their history, so they are wrapped on load. The key and value come from the same row
			g.setWithoutSavingToDB(
				key,
				wrapFromStart(value) as StoredGameAttribute["value"],
			);
		} else {
			g.setWithoutSavingToDB(key, value);
		}
	}
};

// Settings added after a league was created take their default, so a new setting needs no migration
const setMissingDefaults = () => {
	for (const key of helpers.keys(defaultGameAttributes)) {
		if (gValues[key] === undefined) {
			g.setWithoutSavingToDB(key, defaultGameAttributes[key]);
		}
	}
};

// A new league never stores its team info cache, so it is built from the teams each time the league opens
const setTeamInfoCacheFromTeams = async () => {
	if (gValues.teamInfoCache === undefined) {
		g.setWithoutSavingToDB(
			"teamInfoCache",
			getTeamInfoCache(await idb.cache.teams.getAll()),
		);
	}
};

// Needs the scouting seed. Brings the GMs in line with any change to the user's team or the active teams since the last load. The user's GM comes after, so the user's drawn name never repeats one of theirs
const ensureGms = async () => {
	await ensureExecutivesSafely();
	await ensureUserGm();
};

/**
 * Load game attributes from the database and update the global variable g.
 *
 * @return {Promise}
 */
const loadGameAttributes = async () => {
	await loadStoredAttributes();
	await setTeamInfoCacheFromTeams();
	setMissingDefaults();
	await ensureGms();
	await gameAttributesToUI(gValues);
};

export default loadGameAttributes;
