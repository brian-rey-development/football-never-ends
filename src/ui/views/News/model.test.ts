import { assert, describe, test } from "vitest";
import { groupStories, type Story } from "./model.ts";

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
});
