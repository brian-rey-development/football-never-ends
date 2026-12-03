import { assert, test } from "vitest";
import type { NewLeagueSettings } from "../../../common/settingsTypes.ts";
import { getSettingsFromGameAttributes } from "./getSettingsFromGameAttributes.ts";

const defaults = {
	randomization: "none",
	salaryCap: 100_000,
	maxRosterSize: 53,
} as unknown as NewLeagueSettings;

test("settings that no longer exist in a league file are ignored", () => {
	const settings = getSettingsFromGameAttributes(
		{ elam: true, dh: "none", realPlayerDeterminism: 1, salaryCap: 123_456 },
		defaults,
	);

	assert.strictEqual(settings.salaryCap, 123_456);
	assert.strictEqual(settings.maxRosterSize, 53);
	assert.notProperty(settings, "elam");
	assert.notProperty(settings, "dh");
	assert.notProperty(settings, "realPlayerDeterminism");
});
