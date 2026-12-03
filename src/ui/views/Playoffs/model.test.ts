import { assert, describe, test } from "vitest";
import { bracketRounds } from "./bracket.tsx";
import {
	championOf,
	currentRound,
	fieldSize,
	formatNote,
	outcomes,
	userStatus,
	type PlayoffsView,
	type Series,
	type SeriesTeam,
} from "./model.ts";

const team = (tid: number, seed: number, won = 0, cid = 0): SeriesTeam => ({
	tid,
	seed,
	cid,
	won,
	abbrev: `T${tid}`,
	region: `City ${tid}`,
	colors: ["#000", "#111", "#222"],
	regularSeason: { won: 10, lost: 7 },
});

const series = (home: SeriesTeam, away?: SeriesTeam): Series => ({
	home,
	away,
});

// Eight first round slots, two of them byes, like a 14 team field with one bye per conference
const firstRound = [
	series(team(1, 1)),
	series(team(4, 4, 1), team(5, 5, 0)),
	series(team(3, 3, 0), team(6, 6, 1)),
	series(team(2, 2, 1), team(7, 7, 0)),
	series(team(11, 1, 0, 1)),
	series(team(14, 4, 1, 1), team(15, 5, 0, 1)),
	series(team(13, 3, 1, 1), team(16, 6, 0, 1)),
	series(team(12, 2, 1, 1), team(17, 7, 0, 1)),
];

const viewOf = (rounds: Series[][]): PlayoffsView =>
	({
		canEdit: false,
		confNames: ["East", "West"],
		finalMatchups: true,
		numGamesPlayoffSeries: [1, 1, 1, 1],
		numGamesToWinSeries: [1, 1, 1, 1],
		playIns: undefined,
		playoffsByConf: 2,
		season: 2026,
		series: [...rounds, ...Array.from({ length: 4 - rounds.length }, () => [])],
		teamsToEdit: [],
	}) as PlayoffsView;

describe("Playoffs model", () => {
	test("a bye marks neither team as a winner", () => {
		assert.deepEqual(outcomes(series(team(1, 1)), 1), [undefined, undefined]);
		assert.deepEqual(outcomes(series(team(1, 1, 1), team(2, 8)), 1), [
			"won",
			"lost",
		]);
		assert.deepEqual(outcomes(series(team(1, 1, 2), team(2, 8, 3)), 4), [
			undefined,
			undefined,
		]);
	});

	test("the field counts every team and the byes", () => {
		const view = viewOf([firstRound]);
		assert.deepEqual(fieldSize(view), { teams: 14, byes: 2 });
		assert.equal(formatNote(view), "2 byes, single games");
	});

	test("the user's team reads as alive, knocked out or absent", () => {
		const view = viewOf([firstRound]);
		assert.equal(userStatus(view, 1)?.value, "Alive");
		assert.equal(userStatus(view, 3)?.value, "Out in the 1st round");
		assert.equal(userStatus(view, 99), undefined);
	});

	test("the current round is the last one with series, and the final names a champion", () => {
		const finals = [series(team(1, 1, 1), team(12, 2, 0, 1))];
		const view = viewOf([firstRound, [], [], finals]);
		assert.equal(currentRound(view), 3);
		assert.equal(championOf(view)?.tid, 1);
		assert.equal(userStatus(view, 1)?.value, "Champions");
		assert.equal(championOf(viewOf([firstRound])), undefined);
	});

	test("rounds not yet drawn still get a slot for every series", () => {
		const rounds = bracketRounds({ view: viewOf([firstRound]), userTid: 3 });
		assert.deepEqual(
			rounds.map((r) => r.series.length),
			[8, 4, 2, 1],
		);
		assert.equal(rounds[1]!.series[0]!.teams[0], undefined);
		assert.isTrue(rounds[0]!.series[2]!.teams[0]!.subject);
		assert.equal(rounds[0]!.series[0]!.teams[1], undefined);
	});
});
