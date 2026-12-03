import { assert, describe, test } from "vitest";
import { columnIndex, readerFor } from "./rowReader.ts";
import { fitLogistic, predict, type Sample } from "./logistic.ts";
import { fitEndOfHalf, fitExpectedPoints, nonIncreasing } from "./matchEp.ts";
import type { MatchRow } from "./matchRows.ts";
import {
	LOCATION_COLUMNS,
	collectLocations,
	emptyLocationCounts,
	fitLocationRates,
} from "./matchLocations.ts";
import { MATCH_COLUMNS, toMatchRow } from "./matchRows.ts";

const matchRow = (
	values: Partial<Record<(typeof MATCH_COLUMNS)[number], string>>,
) =>
	toMatchRow(
		readerFor(
			MATCH_COLUMNS.map((c) => values[c] ?? ""),
			columnIndex(MATCH_COLUMNS, MATCH_COLUMNS),
		),
		2024,
	);

const BASE = {
	game_id: "g1",
	qtr: "2",
	down: "1",
	ydstogo: "10",
	yardline_100: "75",
	game_seconds_remaining: "1900",
	half_seconds_remaining: "100",
	score_differential: "3",
	posteam_timeouts_remaining: "3",
	defteam_timeouts_remaining: "2",
	spread_line: "4",
	result: "10",
	ep: "0.9",
	wp: "0.6",
	vegas_wp: "0.62",
};

describe("toMatchRow", () => {
	test("keeps the spread and result as they are for a home possession", () => {
		const row = matchRow({ ...BASE, posteam_type: "home" });
		assert.strictEqual(row?.spread, 4);
		assert.isTrue(row?.won);
	});

	test("reverses the spread and result for an away possession", () => {
		const row = matchRow({ ...BASE, posteam_type: "away" });
		assert.strictEqual(row?.spread, -4);
		assert.isFalse(row?.won);
	});

	test("drops a tied game, overtime and a snap with no down", () => {
		const home = { ...BASE, posteam_type: "home" };
		assert.isUndefined(matchRow({ ...home, result: "0" }));
		assert.isUndefined(matchRow({ ...home, qtr: "5" }));
		assert.isUndefined(matchRow({ ...home, down: "" }));
	});
});

describe("fitLogistic", () => {
	test("recovers the coefficients that drew the outcomes", () => {
		let seed = 12345;
		const uniform = () => {
			seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
			return seed / 2 ** 32;
		};
		const truth = [-0.5, 1.2];
		const samples: Sample[] = Array.from({ length: 20000 }, () => {
			const x = [1, uniform() * 4 - 2];
			return { x, y: uniform() < predict(truth, x) ? 1 : 0 };
		});
		const beta = fitLogistic(samples, {
			ridge: 1e-6,
			maxIterations: 50,
			tolerance: 1e-9,
		});
		assert.approximately(beta[0]!, truth[0]!, 0.1);
		assert.approximately(beta[1]!, truth[1]!, 0.1);
	});
});

describe("nonIncreasing", () => {
	test("pools a rise into its neighbours by weight and leaves a fall alone", () => {
		assert.deepStrictEqual(nonIncreasing([3, 2, 1], [1, 1, 1]), [3, 2, 1]);
		assert.deepStrictEqual(nonIncreasing([1, 3], [1, 3]), [2.5, 2.5]);
	});
});

describe("location rates", () => {
	const locationRow = (
		values: Partial<Record<(typeof LOCATION_COLUMNS)[number], string>>,
	) =>
		readerFor(
			LOCATION_COLUMNS.map((c) => values[c] ?? ""),
			columnIndex(LOCATION_COLUMNS, LOCATION_COLUMNS),
		);

	const rates = async (rows: ReturnType<typeof locationRow>[]) => {
		const counts = emptyLocationCounts();
		await collectLocations(
			(async function* () {
				yield* rows;
			})(),
			counts,
		);
		return fitLocationRates(counts);
	};

	const allGroups = [
		...Array.from({ length: 6 }, (_, i) =>
			locationRow({
				play_type: "pass",
				pass_location: "middle",
				air_yards: String(i * 5 - 2),
			}),
		),
		...[0, 1].flatMap((scramble) =>
			["0", "5", "12"].map((yards) =>
				locationRow({
					play_type: "run",
					run_location: "middle",
					qb_scramble: String(scramble),
					yards_gained: yards,
				}),
			),
		),
	];

	test("every cell is a distribution", async () => {
		const { pass, run } = await rates(allGroups);
		for (const cell of [...pass.flat(), ...run.flat()]) {
			assert.approximately(
				cell.reduce((a, b) => a + b, 0),
				1,
				1e-3,
			);
		}
	});

	test("a group with no plays is an error, not a made-up distribution", async () => {
		let failure: unknown;
		try {
			await rates([]);
		} catch (error) {
			failure = error;
		}
		assert.instanceOf(failure, Error);
	});

	test("a run to the left through the tackle gap is a left tackle lane, and a scramble is counted apart", async () => {
		const tackle = locationRow({
			play_type: "run",
			run_location: "left",
			run_gap: "tackle",
			yards_gained: "4",
		});
		const scramble = { ...tackle, qb_scramble: "1" };
		const many = Array.from({ length: 500 }, () => tackle);
		const { run } = await rates([
			...allGroups,
			...many,
			locationRow({
				...scramble,
				play_type: "run",
				qb_scramble: "1",
				run_location: "right",
				run_gap: "end",
				yards_gained: "4",
			}),
		]);
		const NORMAL = 1;
		const LEFT_TACKLE = 1;
		assert.isAbove(run[0]![NORMAL]![LEFT_TACKLE]!, 0.9);
		assert.isBelow(run[1]![NORMAL]![LEFT_TACKLE]!, 0.3);
	});

	test("a sack has no pass location to count", async () => {
		const sack = locationRow({
			play_type: "pass",
			sack: "1",
			pass_location: "left",
			air_yards: "5",
		});
		const { pass } = await rates([
			...allGroups,
			...Array.from({ length: 500 }, () => sack),
		]);
		const FIVE_TO_NINE_AIR_YARDS = 2;
		const COMPLETE = 0;
		const LEFT = 0;
		assert.isBelow(pass[FIVE_TO_NINE_AIR_YARDS]![COMPLETE]![LEFT]!, 0.2);
	});
});

describe("fitEndOfHalf", () => {
	const row = (
		yardsToGoal: number,
		halfSecondsLeft: number,
		nflEp: number,
	): MatchRow => ({
		season: 2024,
		gameId: "g",
		down: 1,
		toGo: 10,
		yardsToGoal,
		secondsLeft: 3000,
		halfSecondsLeft,
		scoreDiff: 0,
		timeoutsOffense: 3,
		timeoutsDefense: 3,
		spread: 0,
		won: true,
		nflEp,
		nflWp: 0.5,
		vegasWp: 0.5,
	});
	const YARD_LINES = [20, 40, 60, 80];
	const clockFree = YARD_LINES.flatMap((y) =>
		Array.from({ length: 100 }, () => row(y, 900, (100 - y) / 25)),
	);
	const FIRST_DOWN_AT_50 = [0, 4, 49] as const;

	test("a band whose plays are worth a point less than the surface sits about a point below it", () => {
		const late = YARD_LINES.flatMap((y) =>
			Array.from({ length: 100 }, () => row(y, 10, (100 - y) / 25 - 1)),
		);
		const { table } = fitExpectedPoints(clockFree);
		const { tables } = fitEndOfHalf(late, table);
		const [down, bucket, yard] = FIRST_DOWN_AT_50;
		const surface = table[down]![bucket]![yard]!;
		assert.approximately(tables[0]![down]![bucket]![yard]! - surface, -1, 0.15);
	});

	test("every band keeps expected points falling away from the goal line", () => {
		const late = YARD_LINES.flatMap((y, i) =>
			Array.from({ length: 100 }, () => row(y, 10, i % 2 === 0 ? 3 : 1)),
		);
		const { table } = fitExpectedPoints(clockFree);
		const { tables } = fitEndOfHalf(late, table);
		for (const band of tables) {
			const series = band[0]![5]!;
			series.slice(1).forEach((v, i) => assert.isAtMost(v, series[i]! + 1e-9));
		}
	});
});
