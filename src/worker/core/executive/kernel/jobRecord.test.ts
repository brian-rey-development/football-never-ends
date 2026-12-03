import { afterEach, assert, beforeEach, describe, test } from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import type { ExecutiveTenure } from "../../../../common/executiveTypes.ts";
import type { TeamSeason } from "../../../../common/types/team.ts";
import { mockIDBLeague, resetCache, resetG } from "../../../../test/helpers.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { markAt } from "../testing/evidenceKit.ts";
import { jobRecord, loadJobSeasons } from "./jobRecord.ts";
import type { JobSeason } from "./jobRecord.ts";

const NUM_ROUNDS = 4;
const SEASON = 2020;

const row = (
	season: number,
	won: number,
	lost: number,
	playoffRoundsWon = -1,
	tid = 1,
): JobSeason => ({
	tid,
	season,
	won,
	lost,
	tied: 0,
	playoffRoundsWon,
	numPlayoffRounds: NUM_ROUNDS,
});

const tenure = (
	startSeason: number,
	endSeason?: number,
	tid = 1,
): ExecutiveTenure => ({
	tid,
	start: markAt(startSeason, PHASE.PRESEASON),
	...(endSeason === undefined
		? {}
		: { end: markAt(endSeason, PHASE.PRESEASON) }),
});

describe("jobRecord", () => {
	test("sums the seasons a tenure covers, with playoff trips and titles", () => {
		const rows = [
			row(2017, 9, 8, -1),
			row(2018, 12, 5, 2),
			row(2019, 14, 3, NUM_ROUNDS),
		];
		assert.deepStrictEqual(jobRecord([tenure(2017)], rows, 2019), {
			seasons: 3,
			won: 35,
			lost: 16,
			tied: 0,
			playoffAppearances: 2,
			titles: 1,
		});
	});

	test("two tenures count only their own seasons", () => {
		const rows = [row(2016, 5, 12), row(2017, 9, 8), row(2018, 8, 9)];
		const record = jobRecord([tenure(2016, 2017), tenure(2018)], rows, 2018);
		assert.strictEqual(record.seasons, 2);
		assert.strictEqual(record.won, 13);
	});

	test("a handover season belongs to the successor", () => {
		const handover = markAt(2018, PHASE.REGULAR_SEASON);
		const before = [
			{ tid: 1, start: markAt(2016, PHASE.PRESEASON), end: handover },
		];
		const after = [{ tid: 1, start: handover }];
		const rows = [row(2017, 9, 8), row(2018, 8, 9)];
		assert.strictEqual(jobRecord(before, rows, 2018).seasons, 1);
		assert.strictEqual(jobRecord(after, rows, 2018).seasons, 1);
		assert.strictEqual(jobRecord(before, rows, 2018).won, 9);
		assert.strictEqual(jobRecord(after, rows, 2018).won, 8);
	});

	test("a season that ended before the handover stays with the predecessor", () => {
		const handover = markAt(2018, PHASE.AFTER_TRADE_DEADLINE);
		const before = [
			{ tid: 1, start: markAt(2016, PHASE.PRESEASON), end: handover },
		];
		const after = [{ tid: 1, start: handover }];
		assert.strictEqual(jobRecord(before, [row(2018, 8, 9)], 2018).seasons, 1);
		assert.strictEqual(jobRecord(after, [row(2018, 8, 9)], 2018).seasons, 0);
	});

	test("seasons on another team or with no row are skipped", () => {
		const rows = [row(2017, 9, 8, -1, 5)];
		assert.strictEqual(jobRecord([tenure(2016)], rows, 2018).seasons, 0);
	});

	test("a GM hired this season with no games has a zero record, not NaN", () => {
		const record = jobRecord([tenure(2018)], [row(2018, 0, 0)], 2018);
		assert.deepStrictEqual(record, {
			seasons: 0,
			won: 0,
			lost: 0,
			tied: 0,
			playoffAppearances: 0,
			titles: 0,
		});
	});

	test("a league with no playoffs never has a title", () => {
		const noPlayoffs = { ...row(2018, 10, 7, -1), numPlayoffRounds: 0 };
		assert.strictEqual(jobRecord([tenure(2018)], [noPlayoffs], 2018).titles, 0);
	});

	test("rows after the current season are ignored", () => {
		const record = jobRecord([tenure(2016)], [row(2030, 9, 8)], 2018);
		assert.strictEqual(record.seasons, 0);
	});
});

describe("loadJobSeasons", () => {
	beforeEach(async () => {
		resetG();
		g.setWithoutSavingToDB("season", SEASON);
		g.setWithoutSavingToDB("numGamesPlayoffSeries", [3, 3, 3, 1] as never);
		idb.league = mockIDBLeague();
		const teamSeason = (season: number, tid: number) =>
			({
				tid,
				season,
				won: 8,
				lost: 9,
				tied: 0,
				playoffRoundsWon: -1,
			}) as TeamSeason;
		await resetCache({
			teamSeasons: [
				teamSeason(2018, 1),
				teamSeason(2019, 1),
				teamSeason(2019, 2),
			],
		});
	});

	afterEach(() => {
		idb.league = undefined as never;
	});

	test("reads the seasons of each tenure on the tenure's team", async () => {
		const rows = await loadJobSeasons([tenure(2018, 2019)]);
		assert.deepStrictEqual(
			rows.map((r) => [r.tid, r.season, r.numPlayoffRounds]),
			[
				[1, 2018, 4],
				[1, 2019, 4],
			],
		);
	});

	test("an open tenure reads through the current season", async () => {
		const rows = await loadJobSeasons([tenure(2018)]);
		assert.deepStrictEqual(
			rows.map((r) => r.season),
			[2018, 2019],
		);
	});
});
