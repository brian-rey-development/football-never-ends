import { assert, describe, test } from "vitest";
import { summaryItems, type YearsView } from "./model.ts";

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
		const [best, most, mine] = summaryItems(view);
		assert.strictEqual(best!.note, "P 1, 2026");
		assert.strictEqual(most!.value, 2);
		assert.strictEqual(mine!.value, 1);
	});
});
