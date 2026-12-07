import { assert, describe, test } from "vitest";
import { bestFinish, summaryFacts, type YearsView } from "./model.ts";

const leader = (pid: number, stat: number, userTeam = false) => ({
	pid,
	stat,
	userTeam,
	firstName: "P",
	lastName: String(pid),
});

describe("yearly leaders model", () => {
	test("best season, repeat leader and the user's count", () => {
		const view = {
			stat: "pssYds",
			allLeaders: [
				{ season: 2025, leaders: [leader(1, 4000)] },
				{ season: 2026, leaders: [leader(1, 4500, true)] },
				{ season: 2027, leaders: [leader(2, 4200)] },
			],
		} as unknown as YearsView;
		const [best, most, mine] = summaryFacts(view);
		assert.include(String(best!.value), "P 1, 2026");
		assert.include(String(most!.value), "2");
		assert.strictEqual(mine!.value, 1);
	});

	test("the user's best finish is his highest place among the leaders", () => {
		const row = {
			season: 2026,
			leaders: [leader(1, 9), leader(2, 8, true), leader(3, 7, true)],
		} as unknown as Parameters<typeof bestFinish>[0];
		assert.strictEqual(bestFinish(row)?.place, 2);
		assert.strictEqual(bestFinish({ ...row, leaders: [] }), undefined);
	});
});
