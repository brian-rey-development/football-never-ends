import { assert, describe, test } from "vitest";
import { allSeasons, stintSpan, type TeamStint } from "./model.ts";

const stint = (seasons: number[]) =>
	({ history: seasons.map((season) => ({ season })) }) as unknown as TeamStint;

describe("gm history model", () => {
	test("seasons across teams, newest first", () => {
		const view = { teamHistories: [stint([2025, 2026]), stint([2027])] };
		assert.deepEqual(
			allSeasons(view).map((h) => h.season),
			[2027, 2026, 2025],
		);
	});

	test("a stint reads as one season or a span", () => {
		assert.strictEqual(stintSpan(stint([2026])), "2026");
		assert.strictEqual(stintSpan(stint([2024, 2026, 2025])), "2024 to 2026");
	});
});
