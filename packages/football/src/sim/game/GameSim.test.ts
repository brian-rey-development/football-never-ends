import { makeSeededRandom } from "@fne/kernel";
import { afterEach, assert, describe, test, vi } from "vitest";
import { GameSim } from "./GameSim.ts";
import { makeTeams, TEST_SETTINGS } from "./testing/fixtures.ts";

const SEED = 20250906;

const playGame = (seed: number) =>
	new GameSim({
		gid: 1,
		teams: makeTeams(),
		doPlayByPlay: true,
		homeCourtFactor: 1,
		neutralSite: false,
		allStarGame: false,
		baseInjuryRate: 0,
		settings: TEST_SETTINGS,
		rng: makeSeededRandom(seed),
	}).run();

afterEach(() => {
	vi.restoreAllMocks();
});

describe("GameSim without a league", () => {
	test("plays a whole game from plain teams and settings", () => {
		const result = playGame(SEED);
		for (const t of result.team) {
			const byQuarter = t.stat.ptsQtrs.reduce(
				(sum: number, pts: number) => sum + pts,
				0,
			);
			assert.strictEqual(byQuarter, t.stat.pts);
			assert.isAtLeast(t.stat.ptsQtrs.length, TEST_SETTINGS.numPeriods);
		}
		assert.notStrictEqual(
			result.team[0].stat.pts,
			result.team[1].stat.pts,
			"overtime breaks ties when there is no limit",
		);
	});

	test("draws only from the rng it was given", () => {
		const random = vi.spyOn(Math, "random");
		playGame(SEED);
		assert.strictEqual(random.mock.calls.length, 0);
	});

	test("replays the same game for the same seed", () => {
		const first = playGame(SEED);
		const second = playGame(SEED);
		assert.deepEqual(second.team[0].stat, first.team[0].stat);
		assert.deepEqual(second.team[1].stat, first.team[1].stat);
		assert.deepEqual(second.scoringSummary, first.scoringSummary);
	});
});
