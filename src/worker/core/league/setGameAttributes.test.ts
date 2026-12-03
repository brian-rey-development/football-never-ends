import { afterEach, assert, beforeEach, test, vi } from "vitest";
import { resetCache, resetG } from "../../../test/helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import college from "../college/index.ts";
import setGameAttributes from "./setGameAttributes.ts";
import * as collegeClasses from "../draft/collegeClasses.ts";
import * as generatedClasses from "../draft/restoreGeneratedClasses.ts";

beforeEach(async () => {
	resetG();
	await resetCache({});
	local.leagueLoaded = true;
	vi.spyOn(college, "onSettingChange").mockImplementation(() => {});
	vi.spyOn(generatedClasses, "restoreGeneratedClasses").mockResolvedValue();
	vi.spyOn(collegeClasses, "leaveClassesToCollege").mockResolvedValue(0);
});

afterEach(() => {
	vi.restoreAllMocks();
});

test("turning the college league on tells the college league after the setting is stored", async () => {
	let seenByHook: boolean | undefined;
	vi.mocked(college.onSettingChange).mockImplementation(() => {
		seenByHook = g.get("collegeLeague");
	});
	await setGameAttributes({ collegeLeague: true });
	assert.deepStrictEqual(vi.mocked(college.onSettingChange).mock.calls, [
		[true],
	]);
	assert.isTrue(seenByHook);
	assert.isTrue((await idb.cache.gameAttributes.get("collegeLeague"))?.value);
});

test("turning the college league off tells the college league", async () => {
	g.setWithoutSavingToDB("collegeLeague", true);
	await setGameAttributes({ collegeLeague: false });
	assert.deepStrictEqual(vi.mocked(college.onSettingChange).mock.calls, [
		[false],
	]);
});

test("turning the college league off saves the league before the college league lets go of what is not saved", async () => {
	g.setWithoutSavingToDB("collegeLeague", true);
	const order: string[] = [];
	vi.spyOn(idb.cache, "flush").mockImplementation(() => {
		order.push("save");
		return Promise.resolve();
	});
	vi.mocked(college.onSettingChange).mockImplementation(() => {
		order.push("tell");
	});
	await setGameAttributes({ collegeLeague: false });
	assert.deepStrictEqual(order, ["save", "tell"]);
});

test("a change to another setting, or no change, does not tell the college league", async () => {
	await setGameAttributes({ collegeLeague: false, numGames: 12 });
	assert.strictEqual(vi.mocked(college.onSettingChange).mock.calls.length, 0);
});

test("a league that is still being created does not start the college league", async () => {
	local.leagueLoaded = false;
	await setGameAttributes({ collegeLeague: true });
	assert.strictEqual(vi.mocked(college.onSettingChange).mock.calls.length, 0);
});

test("a change to the college league setting asks for the generated classes to be restored", async () => {
	g.setWithoutSavingToDB("collegeLeague", true);
	await setGameAttributes({ collegeLeague: false });
	assert.lengthOf(
		vi.mocked(generatedClasses.restoreGeneratedClasses).mock.calls,
		1,
	);
});

test("turning the college league on asks for the generated classes to be handed to college", async () => {
	await setGameAttributes({ collegeLeague: true });
	assert.lengthOf(
		vi.mocked(collegeClasses.leaveClassesToCollege).mock.calls,
		1,
	);
});

test("a league that is still being created does not hand its classes to college", async () => {
	local.leagueLoaded = false;
	await setGameAttributes({ collegeLeague: true });
	assert.lengthOf(
		vi.mocked(collegeClasses.leaveClassesToCollege).mock.calls,
		0,
	);
});
