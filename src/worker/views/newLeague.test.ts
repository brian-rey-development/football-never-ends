import "fake-indexeddb/auto";
import {
	afterAll,
	assert,
	beforeAll,
	beforeEach,
	describe,
	test,
} from "vitest";
import connectMeta from "../db/connectMeta.ts";
import { idb } from "../db/idb.ts";
import { SafeIdb } from "../db/SafeIdb.ts";
import { putMetaAttribute } from "../db/metaAttributes.ts";
import { defaultGameAttributes } from "../../common/defaultGameAttributes.ts";
import { unwrapGameAttribute } from "../../common/unwrapGameAttribute.ts";
import defaultNewLeagueSettings from "./defaultNewLeagueSettings.ts";
import newLeague, {
	getDefaultSettings,
	getDefaultSettingsOverrides,
} from "./newLeague.ts";

const loadNewLeague = async () => {
	const data = await newLeague.load({
		inputs: { lid: undefined, type: "custom" },
		updateEvents: new Set(),
		prevInputs: undefined,
		prevOutput: {},
		conditions: {} as never,
	});
	return data!.defaultSettings as { collegeLeague: boolean };
};

const loadDefaultSettingsPage = async () => {
	const data = await defaultNewLeagueSettings.load({
		inputs: {},
		updateEvents: new Set(["firstRun"]),
		prevInputs: undefined,
		prevOutput: {},
		conditions: {} as never,
	});
	return data!.defaultSettings as { collegeLeague: boolean };
};

const resetMeta = async () => {
	await idb.meta.close();
	idb.meta = new SafeIdb(connectMeta);
};

beforeAll(resetMeta);
afterAll(resetMeta);

beforeEach(async () => {
	await idb.meta.delete("attributes", "defaultSettingsOverrides");
});

describe("the settings of a new football league", () => {
	test("start with the college league on", () => {
		assert.isTrue(getDefaultSettings().collegeLeague);
	});

	test("have the game attribute default on as well", () => {
		assert.isTrue(unwrapGameAttribute(defaultGameAttributes, "collegeLeague"));
	});

	test("show the college league on in the new league form", async () => {
		assert.isTrue((await loadNewLeague()).collegeLeague);
	});

	test("show the college league on in the default settings page", async () => {
		assert.isTrue((await loadDefaultSettingsPage()).collegeLeague);
	});

	test("let a saved override of off win in the new league form", async () => {
		await putMetaAttribute("defaultSettingsOverrides", {
			collegeLeague: false,
		});
		assert.isFalse((await loadNewLeague()).collegeLeague);
	});

	test("keep the default of the page on when the user has pinned it off, so the pin shows as a change", async () => {
		await putMetaAttribute("defaultSettingsOverrides", {
			collegeLeague: false,
		});
		assert.isTrue((await loadDefaultSettingsPage()).collegeLeague);
	});
});

describe("saved default settings", () => {
	test("drop keys of settings the game no longer has and keep the rest", async () => {
		await putMetaAttribute("defaultSettingsOverrides", {
			collegeLeague: false,
			numActiveTeams: 20,
			realStats: "all",
			elam: true,
			dh: "all",
		} as never);
		assert.deepEqual(await getDefaultSettingsOverrides(), {
			collegeLeague: false,
			numActiveTeams: 20,
		});
	});

	test("do not reach a new league with a removed key", async () => {
		await putMetaAttribute("defaultSettingsOverrides", {
			realStats: "all",
		} as never);
		assert.notProperty(await loadNewLeague(), "realStats");
	});

	test("are undefined when none were saved", async () => {
		assert.isUndefined(await getDefaultSettingsOverrides());
	});
});
