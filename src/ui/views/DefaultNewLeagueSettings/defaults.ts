import type { Settings } from "../../../common/settingsTypes.ts";
import type { GameAttributesLeague } from "../../../common/types/gameAttributes.ts";
import { getField } from "../../../common/utils.ts";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import { settings } from "../Settings/settings.tsx";

export const removeSettingsEqualToDefault = (
	candidate: Partial<Settings>,
	defaultSettings: Settings,
) => {
	const changed: Partial<Settings> = {};
	for (const key of helpers.keys(candidate)) {
		if (
			JSON.stringify(candidate[key]) !== JSON.stringify(defaultSettings[key])
		) {
			Object.assign(changed, { [key]: candidate[key] });
		}
	}
	return changed;
};

export const removeUnknownSettings = (
	imported: Partial<GameAttributesLeague> | Partial<Settings>,
): Partial<Settings> => {
	const allowedKeys = new Set<string>(
		settings.flatMap((setting) =>
			setting.partners ? [setting.key, ...setting.partners] : setting.key,
		),
	);
	allowedKeys.add("godMode");
	allowedKeys.add("godModeInPast");

	const known: Partial<Settings> = {};
	for (const key of Object.keys(imported)) {
		if (allowedKeys.has(key)) {
			Object.assign(known, { [key]: getField(imported, key) });
		}
	}
	return known;
};

// godMode and godModeInPast are always here because of SPECIAL_STATE_BOOLEANS, and false is already the default
const withGodModeInPast = (saved: Settings): Partial<Settings> => {
	const next: Partial<Settings> = { ...saved };
	if (next.godMode) {
		next.godModeInPast = true;
	} else {
		delete next.godMode;
		delete next.godModeInPast;
	}
	return next;
};

const warnGodModeSettings = (changed: Partial<Settings>) => {
	const names = helpers
		.keys(changed)
		.map((key) => settings.find((setting) => setting.key === key))
		.filter((setting) => setting?.godModeRequired === "always")
		.map((setting) => setting?.name);
	if (names.length > 0) {
		showNotification({
			type: "error",
			text: `${copy.defaultNewLeagueSettings.godModeRequired}<br>- ${names.join("<br>- ")}`,
			persistent: true,
		});
	}
};

export const saveDefaultSettings = async (
	saved: Settings,
	defaultSettings: Settings,
) => {
	const prepared = withGodModeInPast(saved);
	const changed = removeSettingsEqualToDefault(
		removeUnknownSettings(prepared),
		defaultSettings,
	);
	if (!prepared.godMode) {
		warnGodModeSettings(changed);
	}
	await toWorker("main", "updateDefaultSettingsOverrides", changed);
};
