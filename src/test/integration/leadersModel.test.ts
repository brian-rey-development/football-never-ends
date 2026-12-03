import { assert, beforeAll, describe, test } from "vitest";
import { resetG } from "../helpers.ts";
import { getCategoriesAndStats } from "../../worker/core/season/leaderCategories.ts";
import {
	GROUPS,
	groupOf,
	leaderNote,
	statusMarks,
} from "../../ui/views/Leaders/model.ts";

const leader = (retiredYear: number, hof = false) => ({
	abbrev: "ATL",
	pos: "QB",
	season: undefined,
	hof,
	retiredYear,
});

describe("Football leaders model", () => {
	beforeAll(() => {
		resetG();
	});

	test("every category lands in a tab, and only the cross-position ones are overall", () => {
		const { categories } = getCategoriesAndStats();
		const overall = categories
			.filter((cat) => groupOf(cat.stat) === "overall")
			.map((cat) => cat.stat);
		assert.deepEqual(overall, ["ydsFromScrimmage", "rusRecTD", "av"]);
		const used = new Set(categories.map((cat) => groupOf(cat.stat)));
		assert.deepEqual([...used].sort(), GROUPS.map((g) => g.id).sort());
	});

	test("active is only marked when someone on the list has retired", () => {
		const young = [leader(Infinity), leader(Infinity)];
		assert.isFalse(statusMarks(young, true).active);
		const mixed = [leader(Infinity), leader(2020, true)];
		const marks = statusMarks(mixed, true);
		assert.equal(leaderNote(mixed[0]!, marks), "ATL · QB · Active");
		assert.equal(leaderNote(mixed[1]!, marks), "ATL · QB · Hall of Fame");
		assert.equal(leaderNote(mixed[1]!, statusMarks(mixed, false)), "ATL · QB");
	});
});
