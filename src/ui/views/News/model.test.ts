import { assert, describe, test } from "vitest";
import { frontPage, groupStories, type Story } from "./model.ts";

const story = (eid: number, type: string, tid?: number, score = 0) =>
	({ eid, type, tid, score }) as Story;

describe("news model", () => {
	test("a day of recoveries or of minor injuries becomes one league report, other moves one story per team", () => {
		const items = groupStories([
			story(1, "healed", 3),
			story(2, "healed", 5),
			story(3, "healed", 3),
			story(4, "trade"),
			story(5, "injured", 3, 10),
			story(6, "injured", 5, 10),
			story(7, "injured", 3, 10),
			story(8, "injured", 3),
			story(9, "injured", 5),
		]);
		assert.deepEqual(
			items.map((item) => item.stories.map((s) => s.eid)),
			[[1, 2, 3], [4], [5, 7], [6], [8, 9]],
		);
	});

	test("the front page leads with the two biggest stories and runs the newest down the side", () => {
		const items = groupStories([
			story(1, "playerFeat", 0, 5),
			story(2, "trade", undefined, 30),
			story(3, "award", 1, 20),
			story(4, "release", 2, 0),
		]);
		const { lead, second, headlines, rest } = frontPage(items);
		const eid = (item: (typeof items)[number] | undefined) =>
			item?.stories[0]!.eid;
		assert.strictEqual(eid(lead), 2);
		assert.strictEqual(eid(second), 3);
		assert.deepEqual(headlines.map(eid), [1, 4]);
		assert.deepEqual(rest, []);
	});

	test("a big story gives the lead to newer news as it ages", () => {
		const items = groupStories([
			story(30, "playerFeat", 1, 20),
			...Array.from({ length: 12 }, (_, i) => story(29 - i, "award", i + 2, 0)),
			story(10, "trade", undefined, 40),
		]);
		const { lead } = frontPage(items);
		assert.strictEqual(lead?.stories[0]!.eid, 30);
	});

	test("a fresh big story still leads over a smaller newer one", () => {
		const items = groupStories([
			story(3, "playerFeat", 1, 10),
			story(2, "trade", undefined, 40),
		]);
		assert.strictEqual(frontPage(items).lead?.stories[0]!.eid, 2);
	});
});
