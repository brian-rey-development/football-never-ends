import { expect, test } from "vitest";
import {
	bulkChecked,
	currentBulk,
	getDefaultChecked,
	getExportInfo,
	toggled,
} from "./model.ts";

test("each preset is recognized as the current one", () => {
	for (const type of [
		"default",
		"none",
		"all",
		"teamsOnly",
		"leagueSettingsOnly",
	] as const) {
		expect(currentBulk(bulkChecked(type))).toBe(type);
	}
});

test("a mix of choices is custom", () => {
	const checked = { ...getDefaultChecked(), players: false };
	expect(currentBulk(checked)).toBe("custom");
});

test("unchecking a parent unchecks its part, and checking a part checks the parent", () => {
	const off = toggled(getDefaultChecked(), "teamsBasic");
	expect(off.teamsBasic).toBe(false);
	expect(off.teams).toBe(false);
	const on = toggled(bulkChecked("none"), "teams");
	expect(on.teams).toBe(true);
	expect(on.teamsBasic).toBe(true);
});

test("basic team data alone maps teams to their basics", () => {
	const { map, stores } = getExportInfo(
		[],
		toggled(bulkChecked("teamsOnly"), "teamsBasic"),
	);
	expect(map.teams).toBeUndefined();
	expect(stores).toEqual([]);
	const only = getExportInfo([], bulkChecked("teamsOnly"));
	expect(only.map.teams).toBeTypeOf("function");
});
