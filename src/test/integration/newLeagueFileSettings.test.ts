import { describe, expect, test } from "vitest";
import { getSettingsFromGameAttributes } from "../../ui/views/NewLeague/getSettingsFromGameAttributes.ts";
import { getDefaultSettings } from "../../worker/views/newLeague.ts";

const FILE_SEASON = 2031;

describe("the settings of a new league made from a file", () => {
	test("start with the college league on when the file has no value for it", () => {
		const settings = getSettingsFromGameAttributes(
			{ season: FILE_SEASON },
			getDefaultSettings(),
		);
		expect(settings.collegeLeague).toBe(true);
	});

	test("keep the college league on when the file has it on", () => {
		const settings = getSettingsFromGameAttributes(
			{ collegeLeague: true },
			getDefaultSettings(),
		);
		expect(settings.collegeLeague).toBe(true);
	});

	test("keep the college league off when the file has it off", () => {
		const settings = getSettingsFromGameAttributes(
			{ collegeLeague: [{ start: -Infinity, value: false }] },
			getDefaultSettings(),
		);
		expect(settings.collegeLeague).toBe(false);
	});

	test("keep the default of on when there is no file", () => {
		const settings = getSettingsFromGameAttributes(
			undefined,
			getDefaultSettings(),
		);
		expect(settings.collegeLeague).toBe(true);
	});
});
