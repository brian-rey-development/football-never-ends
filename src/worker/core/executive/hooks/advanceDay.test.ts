import "fake-indexeddb/auto";
import {
	afterAll,
	afterEach,
	assert,
	beforeAll,
	describe,
	test,
	vi,
} from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import { cleanup } from "../../../../test/smoke-helpers.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import play from "../../game/play.ts";
import { advanceDay, resetDayCursors, windowStart } from "./advanceDay.ts";
import { executiveHooks } from "./index.ts";
import { freshExecutives, openTestLeague } from "../testing/testLeague.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../../../test/timeouts.ts";
import newPhase from "../../phase/newPhase.ts";

beforeAll(async () => {
	await openTestLeague();
	await freshExecutives();
	await newPhase(PHASE.REGULAR_SEASON, {});
}, 120_000);
afterAll(cleanup);

afterEach(() => {
	vi.restoreAllMocks();
	resetDayCursors();
}, LEAGUE_SETUP_TIMEOUT_MS);

const gamesPlayed = async () => {
	const games = await idb.cache.games.getAll();
	return games.length;
};

const DAY_TIMEOUT_MS = 120_000;

describe("play", () => {
	test(
		"simulating a day rotates the cursor",
		async () => {
			resetDayCursors();
			await play(1, {});
			const first = windowStart(g.get("lid"), g.get("season"));
			assert.isUndefined(first);
			await play(1, {});
			assert.isNumber(windowStart(g.get("lid"), g.get("season")));
		},
		DAY_TIMEOUT_MS,
	);

	test(
		"a throwing advanceDay does not stop the simulation of a day",
		async () => {
			vi.spyOn(console, "error").mockImplementation(() => {});
			const hook = vi
				.spyOn(executiveHooks, "advanceDay")
				.mockRejectedValue(new Error("down"));
			const before = await gamesPlayed();
			await play(1, {});
			assert.strictEqual(hook.mock.calls.length, 1);
			assert.isAbove(await gamesPlayed(), before);
		},
		DAY_TIMEOUT_MS,
	);

	test("advanceDay is a no-op outside the regular season", async () => {
		const spy = vi.spyOn(idb.cache, "nextId");
		const original = g.get("phase");
		g.setWithoutSavingToDB("phase", PHASE.PLAYOFFS);
		await advanceDay();
		g.setWithoutSavingToDB("phase", original);
		assert.strictEqual(spy.mock.calls.length, 0);
	});
});
