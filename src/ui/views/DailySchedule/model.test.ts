import { assert, describe, test } from "vitest";
import { finalText, neighborDays, userFirst, type DayView } from "./model.ts";

const game = (gid: number, home: number, away: number) => ({
	gid,
	teams: [{ tid: home }, { tid: away }] as const,
});

describe("weekly schedule model", () => {
	test("the user's game comes first and the trade deadline is left out", () => {
		const games = [game(1, 4, 5), game(2, -1, -2), game(3, 2, 7)];
		assert.deepEqual(
			userFirst(games, 7).map((g) => g.gid),
			[3, 1],
		);
	});

	test("the week picker knows its neighbors", () => {
		const view = {
			day: 2,
			days: [1, 2, 3].map((key) => ({ key, label: `${key}` })),
		} as unknown as DayView;
		assert.deepEqual(neighborDays(view), { prev: 1, next: 3 });
		assert.deepEqual(neighborDays({ ...view, day: 3 }), {
			prev: 2,
			next: undefined,
		});
	});

	test("overtime shows in the result", () => {
		assert.strictEqual(finalText(0), "Final");
		assert.strictEqual(finalText(1), "Final, OT");
		assert.strictEqual(finalText(2), "Final, 2OT");
	});
});
