import { assert, describe, test } from "vitest";
import { difficultyText } from "./difficulty.ts";
import {
	markOf,
	seasonsPlayed,
	sortLeagues,
	starredFirst,
	type League,
} from "./model.ts";

const league = (lid: number, starred = false) =>
	({
		lid,
		starred,
		teamName: "Gold Club",
		season: 2028,
		startingSeason: 2026,
	}) as unknown as League;

describe("league list model", () => {
	test("starred leagues stay on top in their sorted order", () => {
		const sorted = starredFirst([
			league(1),
			league(2, true),
			league(3),
			league(4, true),
		]);
		assert.deepEqual(
			sorted.map((l) => l.lid),
			[2, 4, 1, 3],
		);
	});

	test("leagues sort by name from A to Z and by date from newest to oldest", () => {
		const named = (lid: number, name: string, played: number) =>
			({
				...league(lid),
				name,
				lastPlayed: new Date(played),
				created: new Date(played),
			}) as League;
		const leagues = [
			named(1, "Bravo", 30),
			named(2, "Alpha", 20),
			named(3, "Cobra", 10),
		];
		const order = (key: "league" | "lastPlayed" | "created") =>
			sortLeagues(leagues, key).map((l) => l.lid);
		assert.deepEqual(order("league"), [2, 1, 3]);
		assert.deepEqual(order("lastPlayed"), [1, 2, 3]);
		assert.deepEqual(order("created"), [1, 2, 3]);
	});

	test("seasons count the first one and a missing logo falls back to the name", () => {
		assert.strictEqual(seasonsPlayed(league(1)), 3);
		assert.strictEqual(markOf(league(1)).abbrev, "GOL");
	});

	test("difficulty between two levels reads as the lower one with a plus", () => {
		assert.strictEqual(difficultyText(0), "Normal");
		assert.match(difficultyText(0.1), /\+$/);
	});
});
