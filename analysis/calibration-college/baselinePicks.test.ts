import { assert, describe, test } from "vitest";
import { baselineFigures, toBaselinePick } from "./baselinePicks.ts";
import { draftTargets } from "./draftTargets.ts";

type BaselinePlayer = Parameters<typeof toBaselinePick>[0];

const NUM_TEAMS = 32;

const player = (overrides: Partial<BaselinePlayer> = {}): BaselinePlayer => ({
	born: { year: 1995 },
	college: "Alabama",
	draft: { year: 2017, round: 2, pick: 5 },
	ratings: [{ pos: "WR" }, { pos: "TE" }],
	stats: [],
	...overrides,
});

const row = (season: number, av: number, gs: number, playoffs = false) => ({
	season,
	playoffs,
	av,
	gs,
});

describe("toBaselinePick", () => {
	test("skips a player nobody drafted", () => {
		const undrafted = player({ draft: { year: 2017, round: 0, pick: 0 } });
		assert.isUndefined(toBaselinePick(undrafted, NUM_TEAMS));
	});

	test("numbers the pick across rounds", () => {
		assert.strictEqual(toBaselinePick(player(), NUM_TEAMS)?.pick, 37);
	});

	test("reads position and college at the draft, and the age of his rookie season", () => {
		const pick = toBaselinePick(player(), NUM_TEAMS);
		assert.strictEqual(pick?.age, 23);
		assert.strictEqual(pick?.position, "WR");
		assert.strictEqual(pick?.college, "Alabama");
		assert.strictEqual(pick?.season, 2017);
	});

	test("adds approximate value over regular seasons only", () => {
		const stats = [row(2017, 4, 10), row(2017, 9, 1, true), row(2018, 6, 16)];
		assert.strictEqual(
			toBaselinePick(player({ stats }), NUM_TEAMS)?.careerValue,
			10,
		);
	});

	test("a player who never played has no value and no seasons started", () => {
		const pick = toBaselinePick(player(), NUM_TEAMS);
		assert.strictEqual(pick?.careerValue, 0);
		assert.strictEqual(pick?.seasonsStarted, 0);
	});

	test("counts a season as started from nine starts, summed across teams", () => {
		const stats = [
			row(2017, 1, 5),
			row(2017, 1, 4),
			row(2018, 1, 8),
			row(2019, 1, 17),
			row(2019, 0, 3, true),
		];
		assert.strictEqual(
			toBaselinePick(player({ stats }), NUM_TEAMS)?.seasonsStarted,
			2,
		);
	});
});

describe("baselineFigures", () => {
	test("keeps only the figures a simulated league can measure", () => {
		const window = { first: 2016, last: 2016 };
		const all = draftTargets([], [], {
			draft: window,
			outcome: window,
			prior: window,
		});
		assert.deepEqual(Object.keys(baselineFigures(all)).sort(), [
			"ageShare",
			"orderVsCareer",
			"outcomesByRound",
			"picksPerDraft",
		]);
	});
});
