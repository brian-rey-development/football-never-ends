import { toUI } from "../../util/toUI.ts";
import type {
	GameAttributesLeagueWithHistory,
	GameAttributesLeague,
} from "../../../common/types/gameAttributes.ts";
import type { LocalStateUI } from "../../../common/types/ui.ts";
import { unwrapGameAttribute } from "../../../common/unwrapGameAttribute.ts";
import { gameAttributesSyncedToUi } from "../../../common/gameAttributesSyncedToUi.ts";

type AnyGameAttributes =
	| Partial<GameAttributesLeagueWithHistory>
	| Partial<GameAttributesLeague>;

const getSyncedUpdate = (gameAttributes: AnyGameAttributes) => {
	const update: Partial<GameAttributesLeague> = {};
	for (const key of gameAttributesSyncedToUi) {
		if (Object.hasOwn(gameAttributes, key)) {
			Object.assign(update, {
				[key]: unwrapGameAttribute(gameAttributes, key),
			});
		}
	}
	return update;
};

// Check the key rather than the value, so removing playerBioInfo also clears flagOverrides
const getFlagOverrides = (gameAttributes: AnyGameAttributes) => {
	if (!Object.hasOwn(gameAttributes, "playerBioInfo")) {
		return;
	}

	const flagOverrides: LocalStateUI["flagOverrides"] = {};
	const countries = gameAttributes.playerBioInfo?.countries ?? {};
	for (const [country, { flag }] of Object.entries(countries)) {
		if (flag !== undefined) {
			flagOverrides[country] = flag;
		}
	}
	return flagOverrides;
};

const gameAttributesToUI = async (gameAttributes: AnyGameAttributes) => {
	const update = getSyncedUpdate(gameAttributes);
	const flagOverrides = getFlagOverrides(gameAttributes);

	if (Object.keys(update).length > 0 || flagOverrides !== undefined) {
		await toUI("setGameAttributes", [update, flagOverrides]);
	}
};

export default gameAttributesToUI;
