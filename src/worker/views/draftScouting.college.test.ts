import { assert, beforeEach, test } from "vitest";
import { PHASE } from "../../common/constants.ts";
import { resetCache, resetG } from "../../test/helpers.ts";
import g from "../util/g.ts";
import draftScouting from "./draftScouting.ts";

const SEASON = 2027;

const load = async () => {
	const args = { updateEvents: new Set(["firstRun"]) } as unknown as Parameters<
		typeof draftScouting.load
	>[0];
	return (await draftScouting.load(args))!;
};

const loadClasses = async () => (await load()).footballScouting!.classes;

beforeEach(async () => {
	resetG();
	await resetCache({});
	g.setWithoutSavingToDB("season", SEASON);
	g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
});

test("with the college league on, a class with no prospects yet is marked as still in college", async () => {
	g.setWithoutSavingToDB("collegeLeague", true);
	const classes = await loadClasses();
	assert.deepStrictEqual(
		classes.map((info) => [info.season, info.inCollege, info.prospects.length]),
		[
			[SEASON, true, 0],
			[SEASON + 1, true, 0],
			[SEASON + 2, true, 0],
		],
	);
});

test("once the college season is over this year's class is no longer in college", async () => {
	g.setWithoutSavingToDB("collegeLeague", true);
	g.setWithoutSavingToDB("phase", PHASE.DRAFT_LOTTERY);
	const classes = await loadClasses();
	assert.deepStrictEqual(
		classes.map((info) => info.inCollege),
		[false, true, true],
	);
});

test("with the college league off no class is in college", async () => {
	const classes = await loadClasses();
	assert.deepStrictEqual(
		classes.map((info) => info.inCollege),
		[false, false, false],
	);
});
