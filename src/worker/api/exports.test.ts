import { beforeEach, expect, test } from "vitest";
import { resetG } from "../../test/helpers.ts";
import type { BoxScorePlayer, Game } from "../../common/types/game.ts";
import { playerGameCsvRows } from "./exports.ts";

const player = (
	pid: number,
	stats: Record<string, number>,
): BoxScorePlayer => ({
	pid,
	name: `Player ${pid}`,
	pos: "QB",
	skills: [],
	injury: { type: "Healthy", gamesRemaining: 0 },
	gp: 1,
	...stats,
});

const game = {
	gid: 7,
	playoffs: false,
	season: 2025,
	teams: [
		{
			tid: 0,
			pts: 21,
			players: [player(1, { pss: 30, pssCmp: 20, pssYds: 250 })],
		},
		{ tid: 1, pts: 14, players: [player(2, { rus: 15, rusYds: 80 })] },
	],
} as Pick<Game, "gid" | "playoffs" | "season" | "teams">;

beforeEach(() => {
	resetG();
});

test("the player game CSV marks the winner and loser on both sides", () => {
	const rows = playerGameCsvRows(game, (tid) => `T${tid}`);
	expect(rows.map((row) => row.slice(1, 8))).toEqual([
		[1, "Player 1", "QB", "T0", "T1", "21-14", "W"],
		[2, "Player 2", "QB", "T1", "T0", "14-21", "L"],
	]);
});

test("the player game CSV lists football stats", () => {
	const [passer] = playerGameCsvRows(game, (tid) => `T${tid}`);
	expect(passer).toContain(250);
	expect(passer).toContain(20);
});
