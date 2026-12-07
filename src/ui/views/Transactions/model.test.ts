import { assert, describe, test } from "vitest";
import { countsByType, moveName, moveTypeOf, type Move } from "./model.ts";

const move = (eid: number, type: string, season: number) =>
	({ eid, type, season, text: "" }) as Move;

describe("transactions model", () => {
	const moves = [
		move(5, "trade", 2026),
		move(4, "freeAgent", 2026),
		move(3, "freeAgent", 2025),
		move(2, "draft", 2025),
	];

	test("counts every kind of move, including the ones with none", () => {
		const counts = countsByType(moves);
		assert.deepEqual(
			counts.map((c) => [c.label, c.value]),
			[
				["Trades", 1],
				["Signings", 2],
				["Re-signings", 0],
				["Releases", 0],
				["Draft", 1],
			],
		);
	});

	test("a move reads as plain text for the search", () => {
		const linked = { ...moves[0]!, text: '<a href="/p/1">Ann Lee</a> signed' };
		assert.strictEqual(moveName(linked), "Ann Lee signed");
	});

	test("an unknown kind in the URL falls back to all moves", () => {
		assert.strictEqual(moveTypeOf("retired"), "all");
		assert.strictEqual(moveTypeOf("trade"), "trade");
	});
});
