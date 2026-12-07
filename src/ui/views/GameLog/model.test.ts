import { assert, describe, test } from "vitest";
import type { Game } from "../../../common/types/game.ts";
import {
	boxScoresDeleted,
	logRow,
	quarterText,
	savedTotals,
	scoreFlow,
} from "./model.ts";
import { findPrevNextGids } from "./games.ts";

const game = (gid: number, home: number, away: number) =>
	({
		gid,
		numPeriods: 4,
		overtimes: 0,
		neutralSite: false,
		teams: [
			{ tid: 0, pts: home },
			{ tid: 1, pts: away },
		],
	}) as unknown as Game;

const list = (tid: number, games: Game[]) =>
	({ tid, games, abbrevs: { 0: "ATL", 1: "DAL" } }) as unknown as Parameters<
		typeof logRow
	>[1];

describe("game log model", () => {
	test("a row reads from the listed team's side", () => {
		const row = logRow(game(5, 17, 21), list(1, []), 3);
		assert.strictEqual(row.no, 3);
		assert.strictEqual(row.opponent, "ATL");
		assert.isTrue(row.away);
		assert.strictEqual(row.result, "W");
		assert.strictEqual(row.score, "21-17");
	});

	test("previous and next follow the newest-first order", () => {
		const games = [game(3, 1, 0), game(2, 1, 0), game(1, 1, 0)];
		assert.deepEqual(findPrevNextGids(games, 2), {
			currentGidInList: true,
			nextGid: 3,
			prevGid: 1,
		});
		assert.isFalse(findPrevNextGids(games, 9).currentGidInList);
	});

	test("only an empty past season counts as deleted", () => {
		assert.isTrue(
			boxScoresDeleted({ season: 2024, gamesList: list(0, []) }, 2026),
		);
		assert.isFalse(
			boxScoresDeleted({ season: 2026, gamesList: list(0, []) }, 2026),
		);
		assert.strictEqual(quarterText("OT1"), "OT");
		assert.strictEqual(quarterText("OT2"), "OT2");
	});

	test("the score flow runs from kickoff to the final whistle", () => {
		const flow = scoreFlow(
			[
				{ quarter: "Q1", time: "9:00", score: [0, 7], noPoints: false },
				{ quarter: "Q2", time: "14:30", score: [0, 7], noPoints: true },
				{ quarter: "Q4", time: "0:05", score: [3, 7], noPoints: false },
			],
			4,
			15,
		);
		assert.deepEqual(
			flow.points.map((p) => p.seconds),
			[0, 360, 3595, 3600],
		);
		assert.deepEqual(flow.points.at(-1)?.score, [3, 7]);
		assert.strictEqual(flow.periods, 4);
	});

	test("overtime adds a period to the flow", () => {
		const flow = scoreFlow(
			[{ quarter: "OT1", time: "10:00", score: [6, 0], noPoints: false }],
			4,
			15,
		);
		assert.strictEqual(flow.periods, 5);
		assert.strictEqual(flow.points[1]?.seconds, 3900);
	});

	test("totals come from the team line, or from the players without one", () => {
		const players = [
			{ pssYds: 200, pss: 30, pssSk: 2, pssInt: 1 },
			{ rusYds: 100, rus: 18, fmbLost: 1 },
		];
		const summed = savedTotals({ players });
		assert.strictEqual(summed.yards, 300);
		assert.strictEqual(summed.yardsPerPlay, 6);
		assert.strictEqual(summed.turnovers, 2);
		assert.isUndefined(summed.possessionSeconds);
		const own = savedTotals({ players, pssYds: 180, timePos: 31.5 } as {
			players: object[];
		});
		assert.strictEqual(own.passYards, 180);
		assert.strictEqual(own.possessionSeconds, 1890);
	});
});
