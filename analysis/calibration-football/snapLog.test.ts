import { assert, describe, test } from "vitest";
import { LOG_COLUMNS, collectLog, type SnapLogData } from "./snapLog.ts";
import { columnIndex, readerFor } from "./rowReader.ts";

const INDEX = columnIndex(LOG_COLUMNS, LOG_COLUMNS);

const row = (values: Partial<Record<(typeof LOG_COLUMNS)[number], string>>) =>
	readerFor(
		LOG_COLUMNS.map((c) => values[c] ?? ""),
		INDEX,
	);

const PLAY = {
	season_type: "REG",
	game_id: "g1",
	posteam: "KC",
	defteam: "LV",
	drive: "5",
	qtr: "4",
	score_differential: "7",
	posteam_timeouts_remaining: "2",
	defteam_timeouts_remaining: "3",
	drive_start_transition: "PUNT",
	drive_quarter_start: "4",
	drive_game_clock_start: "3:10",
};

const TIMEOUT = {
	season_type: "REG",
	game_id: "g1",
	play_type: "no_play",
	timeout: "1",
	timeout_team: "LV",
	desc: "Timeout #1 by LV at 01:45.",
};

async function* rows(items: ReturnType<typeof row>[]) {
	yield* items;
}

const collect = async (items: ReturnType<typeof row>[]) => {
	const data: SnapLogData = { snaps: [], gameIds: [] };
	await collectLog(rows(items), 2024, data);
	return data;
};

describe("collectLog", () => {
	test("a timeout row is credited to the scrimmage snap before it", async () => {
		const { snaps } = await collect([
			row({ ...PLAY, play_type: "run", quarter_seconds_remaining: "120" }),
			row(TIMEOUT),
			row({ ...PLAY, play_type: "run", quarter_seconds_remaining: "110" }),
		]);
		assert.isTrue(snaps[0]!.defenseTimeout);
		assert.isFalse(snaps[0]!.offenseTimeout);
		assert.isFalse(snaps[1]!.defenseTimeout);
	});

	test("a return touchdown and a safety score as a touchdown does, so no timeout can follow them", async () => {
		const { snaps } = await collect([
			row({
				...PLAY,
				play_type: "pass",
				interception: "1",
				return_touchdown: "1",
				quarter_seconds_remaining: "90",
			}),
			row({
				...PLAY,
				play_type: "run",
				safety: "1",
				quarter_seconds_remaining: "60",
			}),
			row({ ...PLAY, play_type: "run", quarter_seconds_remaining: "30" }),
		]);
		assert.deepEqual(
			snaps.map((s) => s.scored),
			[true, true, false],
		);
	});

	test("a timeout before a field goal counts for the play before the kick, one after a punt for nothing", async () => {
		const { snaps } = await collect([
			row({ ...PLAY, play_type: "run", quarter_seconds_remaining: "120" }),
			row(TIMEOUT),
			row({
				...PLAY,
				play_type: "field_goal",
				quarter_seconds_remaining: "110",
			}),
			row({
				...TIMEOUT,
				timeout_team: "KC",
				desc: "Timeout #2 by KC at 01:00.",
			}),
		]);
		assert.isTrue(snaps[0]!.defenseTimeout);
		assert.isFalse(snaps[1]!.offenseTimeout);
		assert.strictEqual(snaps[1]!.kind, "fieldGoal");
	});

	test("a failed challenge is a timeout on the play row itself", async () => {
		const { snaps } = await collect([
			row({
				...PLAY,
				play_type: "pass",
				timeout: "1",
				timeout_team: "KC",
				quarter_seconds_remaining: "300",
			}),
		]);
		assert.isTrue(snaps[0]!.offenseTimeout);
	});

	test("timeouts left, the clock class, touchdowns and the drive start are read from the row", async () => {
		const { snaps, gameIds } = await collect([
			row({
				...PLAY,
				play_type: "pass",
				complete_pass: "0",
				quarter_seconds_remaining: "90",
			}),
			row({
				...PLAY,
				play_type: "run",
				rush_touchdown: "1",
				quarter_seconds_remaining: "80",
			}),
			row({ ...PLAY, play_type: "qb_kneel", quarter_seconds_remaining: "40" }),
		]);
		assert.deepEqual(gameIds, ["2024|g1"]);
		assert.strictEqual(snaps[0]!.offenseLeft, 2);
		assert.strictEqual(snaps[0]!.defenseLeft, 3);
		assert.strictEqual(snaps[0]!.clockClass, "stopped");
		assert.strictEqual(snaps[1]!.clockClass, "running");
		assert.isTrue(snaps[1]!.scored);
		assert.strictEqual(snaps[2]!.kind, "kneel");
		assert.deepEqual(snaps[0]!.driveStart, {
			quarter: 4,
			minutesLeft: 3 + 10 / 60,
			cause: "punt",
		});
		assert.closeTo(snaps[0]!.minutesLeft, 1.5, 1e-9);
	});

	test("an unknown drive start clock falls back on the snap's own time", async () => {
		const { snaps } = await collect([
			row({
				...PLAY,
				play_type: "run",
				drive_game_clock_start: "NA",
				quarter_seconds_remaining: "90",
			}),
		]);
		assert.closeTo(snaps[0]!.driveStart.minutesLeft, 1.5, 1e-9);
	});

	test("the clock is stopped by an incomplete pass, a spike, going out of bounds, a penalty or a turnover, and not by a run or a kneel", async () => {
		const play = (rest: Record<string, string>, seconds: number) =>
			row({
				...PLAY,
				quarter_seconds_remaining: String(seconds),
				qtr: "3",
				...rest,
			});
		const { snaps } = await collect([
			play({ play_type: "pass", complete_pass: "0" }, 600),
			play({ play_type: "qb_spike" }, 590),
			play({ play_type: "run", out_of_bounds: "1" }, 580),
			play({ play_type: "run", penalty: "1" }, 570),
			play({ play_type: "run", fumble_lost: "1" }, 560),
			play({ play_type: "pass", interception: "1" }, 550),
			play({ play_type: "run" }, 540),
			play({ play_type: "qb_kneel" }, 530),
			play({ play_type: "pass", complete_pass: "1" }, 520),
		]);
		assert.deepEqual(
			snaps.map((s) => s.clockClass),
			[
				"stopped",
				"stopped",
				"stopped",
				"stopped",
				"stopped",
				"stopped",
				"running",
				"running",
				"running",
			],
		);
	});

	const outOfBoundsSnaps = (quarter: string, seconds: number, gap: number) => {
		const play = (at: number, rest: Record<string, string> = {}) =>
			row({
				...PLAY,
				play_type: "run",
				quarter_seconds_remaining: String(at),
				qtr: quarter,
				...rest,
			});
		return collect([
			play(seconds, { out_of_bounds: "1" }),
			play(seconds - gap),
		]);
	};

	test("going out of bounds stops the clock only when the next snap comes within ten seconds", async () => {
		const quick = await outOfBoundsSnaps("3", 600, 8);
		const slow = await outOfBoundsSnaps("3", 600, 40);
		assert.strictEqual(quick.snaps[0]!.clockClass, "stopped");
		assert.strictEqual(slow.snaps[0]!.clockClass, "running");
	});

	test("going out of bounds at 4:00 of the fourth quarter with a 25 s gap and no timeout leaves the clock running, so the label does not depend on the phase", async () => {
		const snaps = (await outOfBoundsSnaps("4", 240, 25)).snaps;
		assert.strictEqual(snaps[0]!.clockClass, "running");
	});

	const outOfBoundsThenTimeout = async (quarter: string, seconds: number) => {
		const play = (at: number, rest: Record<string, string> = {}) =>
			row({
				...PLAY,
				play_type: "run",
				quarter_seconds_remaining: String(at),
				qtr: quarter,
				...rest,
			});
		const { snaps } = await collect([
			play(seconds, { out_of_bounds: "1" }),
			row(TIMEOUT),
			play(seconds - 3),
		]);
		return snaps[0]!;
	};

	test("a timeout after going out of bounds leaves the class unknown in every phase, because the timeout stopped the clock and the gap cannot say whether the play did", async () => {
		const cases: [string, number][] = [
			["3", 600],
			["4", 600],
			["4", 280],
			["4", 240],
			["4", 100],
			["2", 300],
			["2", 301],
		];
		for (const [quarter, seconds] of cases) {
			const snap = await outOfBoundsThenTimeout(quarter, seconds);
			assert.strictEqual(snap.clockClass, "unknown", `${quarter} ${seconds}`);
		}
	});

	test("only an out of bounds play that nothing else stopped is marked as out of bounds, which is what tells how often one stops the clock", async () => {
		const quick = await outOfBoundsSnaps("3", 600, 8);
		const inBounds = await collect([
			row({ ...PLAY, play_type: "run", quarter_seconds_remaining: "600" }),
			row({ ...PLAY, play_type: "run", quarter_seconds_remaining: "560" }),
		]);
		const penalized = await collect([
			row({
				...PLAY,
				play_type: "run",
				out_of_bounds: "1",
				penalty: "1",
				quarter_seconds_remaining: "600",
			}),
			row({ ...PLAY, play_type: "run", quarter_seconds_remaining: "560" }),
		]);
		assert.isTrue(quick.snaps[0]!.outOfBounds);
		assert.isTrue((await outOfBoundsThenTimeout("4", 600)).outOfBounds);
		assert.isFalse(inBounds.snaps[0]!.outOfBounds);
		assert.isFalse(penalized.snaps[0]!.outOfBounds);
	});

	test("a play that stops the clock itself stays stopped when a timeout follows it out of bounds", async () => {
		const { snaps } = await collect([
			row({
				...PLAY,
				play_type: "run",
				out_of_bounds: "1",
				penalty: "1",
				quarter_seconds_remaining: "600",
				qtr: "3",
			}),
			row(TIMEOUT),
			row({
				...PLAY,
				play_type: "run",
				quarter_seconds_remaining: "590",
				qtr: "3",
			}),
		]);
		assert.strictEqual(snaps[0]!.clockClass, "stopped");
	});

	test("a snap that runs into the two-minute warning is a running clock, because the warning is not a stop the timeout was decided on", async () => {
		const play = (seconds: number, quarter: string) =>
			row({
				...PLAY,
				play_type: "run",
				quarter_seconds_remaining: String(seconds),
				qtr: quarter,
			});
		const { snaps } = await collect([
			play(141, "4"),
			play(120, "4"),
			play(100, "4"),
			play(250, "3"),
			play(100, "3"),
		]);
		assert.deepEqual(
			snaps.map((s) => s.clockClass),
			["running", "running", "running", "running", "running"],
		);
	});

	test("two point tries and kickoffs are not snaps", async () => {
		const { snaps } = await collect([
			row({
				...PLAY,
				play_type: "pass",
				two_point_attempt: "1",
				quarter_seconds_remaining: "90",
			}),
			row({ ...PLAY, play_type: "kickoff", quarter_seconds_remaining: "90" }),
		]);
		assert.strictEqual(snaps.length, 0);
	});
});
