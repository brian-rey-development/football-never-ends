import { assert, describe, test } from "vitest";
import { appended, withPlayer, withSeason, type PlayerInfo } from "./form.ts";

const player = (pid: number, firstSeason: number, lastSeason: number) => ({
	pid,
	firstName: "A",
	lastName: String(pid),
	firstSeason,
	lastSeason,
});

const info = (
	pid: number,
	season: PlayerInfo["season"],
	first = 2024,
	last = 2026,
): PlayerInfo => ({
	p: player(pid, first, last),
	season,
	playoffs: "regularSeason",
});

describe("compare players form", () => {
	test("career on one player puts everyone on career", () => {
		const seasons = withSeason([info(1, 2025), info(2, 2025)], 0, "career").map(
			(i) => i.season,
		);
		assert.deepStrictEqual(seasons, ["career", "career"]);
	});

	test("leaving career keeps each player inside their own seasons", () => {
		const all = [info(1, "career"), info(2, "career", 2020, 2022)];
		const seasons = withSeason(all, 0, 2025).map((i) => i.season);
		assert.deepStrictEqual(seasons, [2025, 2020]);
	});

	test("a new player outside the season range starts at their first season", () => {
		const swapped = withPlayer([info(1, 2026)], 0, player(2, 2020, 2022));
		assert.strictEqual(swapped[0]?.season, 2020);
	});

	test("adding takes the first player not yet chosen and copies the last row", () => {
		const added = appended(
			[info(1, "career")],
			[player(1, 2024, 2026), player(3, 2020, 2022)],
		);
		assert.deepStrictEqual(
			added.map((i) => [i.p.pid, i.season]),
			[
				[1, "career"],
				[3, "career"],
			],
		);
	});
});
