import { afterAll, afterEach, assert, beforeAll, test, vi } from "vitest";
import {
	closeFakeLeague,
	openFakeLeague,
} from "../../../../test/fakeLeague.ts";
import g from "../../../util/g.ts";
import local from "../../../util/local.ts";
import { loadNames } from "../../../util/loadNames.ts";
import * as progress from "./buildProgress.ts";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import { discardPending } from "../io/db.ts";
import { buildWorld } from "./world.ts";

const LID = 7829;
const START = 2026;
const SEEDS = PROGRAMS.slice(0, 8);
const YEARS = 2;
const TIMEOUT = 60_000;

beforeAll(async () => {
	await openFakeLeague(LID);
	local.playerBioInfo = await loadNames();
	g.setWithoutSavingToDB("scoutingSeed", LID);
});

afterEach(() => {
	vi.restoreAllMocks();
});

afterAll(() => {
	discardPending();
	closeFakeLeague();
});

test("nothing is said of a build while none runs", () => {
	assert.isUndefined(progress.buildProgress());
});

test("a year that ends is counted until the build is over", () => {
	progress.reportBuild(3, 13);
	assert.deepStrictEqual(progress.buildProgress(), { done: 3, total: 13 });
	progress.endBuild();
	assert.isUndefined(progress.buildProgress());
});

test(
	"a build counts each of its years and leaves no count behind",
	async () => {
		const reported = vi.spyOn(progress, "reportBuild");
		const ended = vi.spyOn(progress, "endBuild");

		await buildWorld(START, SEEDS, YEARS);

		assert.deepStrictEqual(reported.mock.calls, [
			[1, YEARS],
			[2, YEARS],
		]);
		assert.strictEqual(ended.mock.calls.length, 1);
		assert.isUndefined(progress.buildProgress());
	},
	TIMEOUT,
);
