import { assert, describe, test } from "vitest";
import { CLOCK_COLUMNS, collectSnaps, type ClockData } from "./clockSnaps.ts";
import { columnIndex, readerFor } from "./rowReader.ts";

const INDEX = columnIndex(CLOCK_COLUMNS, CLOCK_COLUMNS);

const row = (values: Partial<Record<(typeof CLOCK_COLUMNS)[number], string>>) =>
	readerFor(
		CLOCK_COLUMNS.map((c) => values[c] ?? ""),
		INDEX,
	);

const PLAY = {
	season_type: "REG",
	game_id: "g1",
	posteam: "KC",
	defteam: "LV",
	drive: "5",
	qtr: "4",
	down: "1",
	ydstogo: "10",
	yardline_100: "60",
	score_differential: "-4",
	yards_gained: "5",
	posteam_timeouts_remaining: "2",
	defteam_timeouts_remaining: "3",
};

async function* rows(items: ReturnType<typeof row>[]) {
	yield* items;
}

const collect = async (items: ReturnType<typeof row>[]) => {
	const data: ClockData = { snaps: [], twoPoints: [] };
	await collectSnaps(rows(items), 2024, data);
	return data;
};

describe("collectSnaps", () => {
	test("a spike between two plays folds into the gap of the play before it", async () => {
		const { snaps } = await collect([
			row({
				...PLAY,
				play_type: "pass",
				complete_pass: "1",
				quarter_seconds_remaining: "120",
			}),
			row({
				...PLAY,
				play_type: "pass",
				qb_spike: "1",
				quarter_seconds_remaining: "105",
			}),
			row({ ...PLAY, play_type: "run", quarter_seconds_remaining: "100" }),
		]);
		assert.strictEqual(snaps.length, 2);
		assert.closeTo(snaps[0]!.gapSeconds ?? 0, 20, 0.001);
		assert.isUndefined(snaps[1]!.gapSeconds);
	});

	test("a timeout row is credited to the team that called it", async () => {
		const { snaps } = await collect([
			row({ ...PLAY, play_type: "run", quarter_seconds_remaining: "120" }),
			row({
				season_type: "REG",
				game_id: "g1",
				play_type: "no_play",
				timeout: "1",
				timeout_team: "LV",
				desc: "Timeout #1 by LV at 01:55.",
			}),
			row({ ...PLAY, play_type: "run", quarter_seconds_remaining: "110" }),
		]);
		assert.isTrue(snaps[0]!.defenseTimeout);
		assert.isFalse(snaps[0]!.offenseTimeout);
		assert.strictEqual(snaps[0]!.defenseTimeouts, 3);
	});

	test("a timeout row after a punt is not credited to the snap before the punt", async () => {
		const { snaps } = await collect([
			row({ ...PLAY, play_type: "run", quarter_seconds_remaining: "300" }),
			row({ ...PLAY, play_type: "punt", quarter_seconds_remaining: "280" }),
			row({
				season_type: "REG",
				game_id: "g1",
				play_type: "no_play",
				timeout: "1",
				timeout_team: "LV",
				desc: "Timeout #1 by LV at 04:30.",
			}),
			row({
				...PLAY,
				drive: "6",
				play_type: "run",
				quarter_seconds_remaining: "260",
			}),
		]);
		assert.strictEqual(snaps.length, 2);
		assert.isFalse(snaps[0]!.defenseTimeout);
		assert.isFalse(snaps[0]!.offenseTimeout);
	});

	test("a failed challenge is a snap of its own that carries the timeout", async () => {
		const { snaps } = await collect([
			row({
				...PLAY,
				play_type: "pass",
				timeout: "1",
				timeout_team: "KC",
				quarter_seconds_remaining: "120",
			}),
			row({ ...PLAY, play_type: "run", quarter_seconds_remaining: "100" }),
		]);
		assert.strictEqual(snaps.length, 2);
		assert.isTrue(snaps[0]!.offenseTimeout);
		assert.isFalse(snaps[1]!.offenseTimeout);
	});

	test("there is no gap across a change of drive", async () => {
		const { snaps } = await collect([
			row({ ...PLAY, play_type: "run", quarter_seconds_remaining: "120" }),
			row({
				...PLAY,
				drive: "6",
				play_type: "run",
				quarter_seconds_remaining: "60",
			}),
		]);
		assert.isUndefined(snaps[0]!.gapSeconds);
	});

	test("two-point tries are collected with their play type", async () => {
		const { twoPoints } = await collect([
			row({
				...PLAY,
				play_type: "pass",
				two_point_attempt: "1",
				two_point_conv_result: "success",
				quarter_seconds_remaining: "300",
			}),
		]);
		assert.deepEqual(twoPoints, [
			{ team: "2024|KC", success: true, isPass: true },
		]);
	});
});
