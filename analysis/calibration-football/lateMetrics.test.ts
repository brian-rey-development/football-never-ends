import { assert, describe, test } from "vitest";
import { LATE_METRICS } from "./lateMetrics.ts";
import type { Dataset, LogSnap } from "./types.ts";

const snap = (rest: Partial<LogSnap> = {}): LogSnap => ({
	game: "g1",
	quarter: 4,
	minutesLeft: 1.5,
	scoreDiff: 7,
	offenseLeft: 1,
	defenseLeft: 2,
	kind: "run",
	clockClass: "running",
	scored: false,
	drive: "d1",
	driveStart: { quarter: 4, minutesLeft: 1.8, cause: "punt" },
	offenseTimeout: false,
	defenseTimeout: false,
	...rest,
});

const dataset = (snapLog: LogSnap[], gameIds = ["g1"]): Dataset => ({
	plays: [],
	fourthDowns: [],
	games: [],
	nullifiedSnaps: 0,
	twoPoints: [],
	snapLog,
	gameIds,
});

const value = (id: string, data: Dataset) =>
	LATE_METRICS.find((m) => m.id === id)!.compute(data).value;

describe("late game metrics", () => {
	test("timeouts left are read from the side that trails at the first snap of the window", () => {
		const data = dataset([
			snap({ minutesLeft: 2.4 }),
			snap({ minutesLeft: 2, offenseLeft: 0 }),
		]);
		assert.strictEqual(value("timeouts_left_q4_leading", data), 1);
		assert.strictEqual(value("timeouts_left_q4_trailing", data), 2);
	});

	test("a tied game has no leading or trailing side", () => {
		assert.isNull(
			value("timeouts_left_q4_trailing", dataset([snap({ scoreDiff: 0 })])),
		);
	});

	test("timeouts are counted by who called them and by the margin", () => {
		const data = dataset([
			snap({ quarter: 2, minutesLeft: 8, offenseTimeout: true }),
			snap({ quarter: 2, minutesLeft: 7.5 }),
			snap({ defenseTimeout: true }),
			snap({ minutesLeft: 1, offenseTimeout: true }),
			snap({ minutesLeft: 0.5 }),
		]);
		assert.strictEqual(value("timeouts_per_game", data), 3);
		assert.strictEqual(value("timeouts_window_trailing", data), 1);
		assert.strictEqual(value("timeouts_window_leading", data), 1);
		assert.strictEqual(value("timeouts_q2", data), 1);
	});

	test("a timeout after a score, a kick, a spike or the last snap of a period is not counted, because the sim cannot call one there", () => {
		const data = dataset([
			snap({ scored: true, offenseTimeout: true }),
			snap({ kind: "punt", offenseTimeout: true }),
			snap({ kind: "spike", defenseTimeout: true }),
			snap({ minutesLeft: 1, defenseTimeout: true }),
			snap({ quarter: 3, minutesLeft: 9, offenseTimeout: true }),
		]);
		assert.strictEqual(value("timeouts_per_game", data), 0);
	});

	test("games without a late snap count as zero", () => {
		const data = dataset([snap()], ["g1", "g2"]);
		assert.strictEqual(value("late_leading_snaps", data), 0.5);
	});

	test("the leading team's plays are split by how its drive started", () => {
		const data = dataset([
			snap(),
			snap({
				minutesLeft: 1.2,
				driveStart: { quarter: 4, minutesLeft: 5, cause: "kickoff" },
			}),
			snap({ kind: "kneel", minutesLeft: 1 }),
			snap({ scoreDiff: 30 }),
		]);
		assert.strictEqual(value("late_leading_snaps", data), 2);
		assert.strictEqual(value("late_leading_snaps_inside", data), 1);
		assert.strictEqual(value("late_leading_snaps_before", data), 1);
		assert.strictEqual(value("late_leading_snaps_punt", data), 1);
		assert.strictEqual(value("late_leading_snaps_kickoff", data), 1);
		assert.strictEqual(value("late_leading_kneels", data), 1);
		assert.strictEqual(value("late_leading_possessions", data), 1);
	});
});
