import { assert, describe, test } from "vitest";
import { PASS_STATE_BUCKETS, PASS_STATE_DEFICITS } from "@fne/football/sim";
import {
	PASS_STATE_COLUMNS,
	isOutsideStatePass,
	isPassRow,
	isStatePass,
	toAttempt,
} from "./passStateRows.ts";
import { columnIndex, readerFor } from "./rowReader.ts";

const INDEX = columnIndex(PASS_STATE_COLUMNS, PASS_STATE_COLUMNS);
const row = (
	values: Partial<Record<(typeof PASS_STATE_COLUMNS)[number], string>>,
) =>
	readerFor(
		PASS_STATE_COLUMNS.map((c) => values[c] ?? ""),
		INDEX,
	);

const PASS = {
	season_type: "REG",
	play_type: "pass",
	down: "2",
	ydstogo: "7",
	yardline_100: "45",
	air_yards: "12",
	complete_pass: "1",
	yards_after_catch: "4",
	qtr: "4",
	quarter_seconds_remaining: "60",
	score_differential: "-3",
};

const FIRST_GAME_STATE = PASS_STATE_BUCKETS;
const stateAt = (bucket: number, deficit: number) =>
	FIRST_GAME_STATE + bucket * PASS_STATE_DEFICITS + deficit;

describe("toAttempt", () => {
	test("puts a pass at 2:00, 1:00 and 0:30 of the fourth quarter in the bucket that ends there, since the edges are inclusive", () => {
		const bucketAt = (seconds: number) =>
			toAttempt(
				row({ ...PASS, quarter_seconds_remaining: String(seconds) }),
				2024,
			)!.state;
		assert.strictEqual(bucketAt(120), stateAt(3, 0));
		assert.strictEqual(bucketAt(60), stateAt(2, 0));
		assert.strictEqual(bucketAt(30), stateAt(1, 0));
		assert.isUndefined(
			toAttempt(row({ ...PASS, quarter_seconds_remaining: "121" }), 2024),
		);
	});

	test("reads what the fit needs from the row", () => {
		assert.deepEqual(toAttempt(row(PASS), 2024), {
			state: stateAt(2, 0),
			season: 2024,
			scoreDiff: -3,
			air: 12,
			down: 2,
			toGo: 7,
			toGoal: 45,
			complete: true,
			interception: false,
			yac: 4,
		});
	});

	test("a lead and a tie share a deficit cell and a trailing offense by more than a score has its own", () => {
		const deficitAt = (scoreDiff: string) =>
			toAttempt(row({ ...PASS, score_differential: scoreDiff }), 2024)!.state;
		assert.strictEqual(deficitAt("0"), stateAt(2, 2));
		assert.strictEqual(deficitAt("14"), stateAt(2, 2));
		assert.strictEqual(deficitAt("-8"), stateAt(2, 0));
		assert.strictEqual(deficitAt("-9"), stateAt(2, 1));
	});

	test("a sack, a scramble, a spike, a kneel and a two point try are not passes of the fit", () => {
		const others = [
			{ sack: "1" },
			{ play_type: "run", qb_scramble: "1" },
			{ play_type: "qb_spike", qb_spike: "1" },
			{ play_type: "qb_kneel", qb_kneel: "1" },
			{ two_point_attempt: "1" },
			{ season_type: "POST" },
		];
		for (const change of others) {
			assert.isUndefined(toAttempt(row({ ...PASS, ...change }), 2024));
			assert.isFalse(isPassRow(row({ ...PASS, ...change })));
		}
	});

	test("a pass with no air yards or no down is left out", () => {
		assert.isUndefined(toAttempt(row({ ...PASS, air_yards: "" }), 2024));
		assert.isUndefined(toAttempt(row({ ...PASS, down: "" }), 2024));
	});
});

describe("the passes of the shifts and the passes of the tables", () => {
	const quarters = ["1", "2", "3", "4", "5"];
	const seconds = ["899", "300", "121", "120", "61", "60", "30", "1", "0"];
	const diffs = ["-20", "-3", "0", "7"];
	const passes = quarters.flatMap((qtr) =>
		seconds.flatMap((s) =>
			diffs.map((d) =>
				row({
					...PASS,
					qtr,
					quarter_seconds_remaining: s,
					score_differential: d,
				}),
			),
		),
	);

	test("are every pass once and none twice", () => {
		const state = passes.filter(isStatePass).length;
		const outside = passes.filter(isOutsideStatePass).length;
		assert.strictEqual(state + outside, passes.length);
		assert.strictEqual(
			passes.filter((r) => isStatePass(r) && isOutsideStatePass(r)).length,
			0,
		);
		assert.isAbove(state, 0);
		assert.isAbove(outside, state);
	});

	test("a pass is a state pass exactly when the fit reads it as an attempt", () => {
		for (const r of passes) {
			assert.strictEqual(isStatePass(r), toAttempt(r, 2024) !== undefined);
		}
	});

	test("overtime has no state", () => {
		const overtime = row({
			...PASS,
			qtr: "5",
			quarter_seconds_remaining: "30",
		});
		assert.isTrue(isOutsideStatePass(overtime));
	});
});
