import { assert, beforeEach, test } from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import { resetG } from "../../../../test/helpers.ts";
import { gameSimSettings } from "../../game/gameSimSettings.ts";
import { COLLEGE_SETTINGS, LEFT_TO_THE_LEAGUE } from "./settings.ts";

const MIN_SETTINGS_READ = 20;
// Set for each game by the college overrides
const SET_PER_GAME = ["season", "phase"];

// The overrides are asked first about every key, so what is asked is what the engine reads
const settingsRead = (phase: Phase) => {
	const asked = new Set<string>();
	const overrides = new Proxy(
		{ phase },
		{
			getOwnPropertyDescriptor: (target, key) => {
				asked.add(String(key));
				return Reflect.getOwnPropertyDescriptor(target, key);
			},
		},
	);
	gameSimSettings(overrides);
	return asked;
};

let read: string[];

beforeEach(() => {
	resetG();
	read = [
		...new Set([
			...settingsRead(PHASE.REGULAR_SEASON),
			...settingsRead(PHASE.PLAYOFFS),
		]),
	].sort();
});

test("the engine settings are read through the overrides", () => {
	assert.isAbove(read.length, MIN_SETTINGS_READ);
});

test("every setting the engine reads is fixed for college or left to the league on purpose", () => {
	const known = new Set<string>([
		...Object.keys(COLLEGE_SETTINGS),
		...LEFT_TO_THE_LEAGUE,
		...SET_PER_GAME,
	]);
	assert.deepStrictEqual(
		read.filter((key) => !known.has(key)),
		[],
	);
});
