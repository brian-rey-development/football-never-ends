import { helpers } from "../../../common/helpers.ts";
import { unwrapGameAttribute } from "../../../common/unwrapGameAttribute.ts";
import type { NewLeagueSettings } from "../../../common/settingsTypes.ts";

const NOT_FROM_FILE = new Set<string>([
	"noStartingInjuries",
	"randomization",
	"giveMeWorstRoster",
]);

type FileKey = Exclude<
	keyof NewLeagueSettings,
	"noStartingInjuries" | "randomization" | "giveMeWorstRoster"
>;

const isFileKey = (key: keyof NewLeagueSettings): key is FileKey =>
	!NOT_FROM_FILE.has(key);

export const getSettingsFromGameAttributes = (
	gameAttributes: Record<string, unknown> | undefined,
	defaultSettings: NewLeagueSettings,
) => {
	const newSettings = helpers.deepCopy(defaultSettings);

	if (gameAttributes) {
		for (const key of helpers.keys(newSettings)) {
			if (!isFileKey(key)) {
				continue;
			}

			const value = unwrapGameAttribute(gameAttributes, key);
			if (value !== undefined) {
				const applied =
					key === "repeatSeason" ? (value as { type?: unknown })?.type : value;
				Object.assign(newSettings, { [key]: applied });
			}
		}
	}

	return newSettings;
};
