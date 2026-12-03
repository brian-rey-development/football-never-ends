import { assert, describe, test } from "vitest";
import {
	finalistNote,
	summaryItems,
	type Finalist,
	type SeasonRow,
} from "./model.ts";

const champ = (tid: number, count: number) =>
	({
		missing: false,
		tid,
		region: `City${tid}`,
		name: "Team",
		won: 12,
		lost: 5,
		tied: 0,
		otl: 0,
		seed: 2,
		count,
	}) as Finalist;

describe("league history model", () => {
	test("a repeat champion says which title it was", () => {
		assert.strictEqual(finalistNote(champ(1, 1)), "12-5, seed 2");
		assert.strictEqual(finalistNote(champ(1, 3)), "12-5, seed 2, 3rd time");
	});

	test("the summary counts the user's titles and the league's most decorated team", () => {
		const seasons = [
			{ season: 2027, champ: champ(4, 2), awards: [] },
			{ season: 2026, champ: champ(4, 1), awards: [] },
			{ season: 2025, champ: champ(1, 1), awards: [] },
			{ season: 2028, champ: undefined, awards: [] },
		] as unknown as SeasonRow[];
		const [mine, most, done] = summaryItems(seasons, 1);
		assert.strictEqual(mine!.value, 1);
		assert.strictEqual(mine!.note, "Last in 2025");
		assert.strictEqual(most!.value, "City4 Team");
		assert.strictEqual(most!.note, "2 titles");
		assert.strictEqual(done!.value, 3);
	});
});
