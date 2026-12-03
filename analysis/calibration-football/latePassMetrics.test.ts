import { assert, describe, test } from "vitest";
import { LATE_PASS_METRICS } from "./latePassMetrics.ts";
import type { Dataset, Play } from "./types.ts";

const pass = (rest: Partial<Play> = {}): Play => ({
	down: 1,
	toGo: 10,
	kind: "pass",
	intendedYds: 10,
	complete: true,
	interception: false,
	yds: 10,
	yardsToGoal: 60,
	quarter: 4,
	minutesLeft: 1,
	scoreDiff: -3,
	td: false,
	drive: "d",
	period: 0,
	passerId: undefined,
	rusherId: undefined,
	targetId: undefined,
	teamGame: "g",
	team: "A",
	...rest,
});

const dataset = (plays: Play[]): Dataset => ({
	plays,
	fourthDowns: [],
	games: [],
	nullifiedSnaps: 0,
	twoPoints: [],
	snapLog: [],
	gameIds: [],
});

const value = (id: string, plays: Play[]) =>
	LATE_PASS_METRICS.find((m) => m.id === id)!.compute(dataset(plays)).value;

describe("late passing metrics", () => {
	test("only the passes of a trailing offense in the last two minutes of the game count", () => {
		const plays = [
			pass({ complete: false, yds: 0 }),
			pass({ scoreDiff: 7 }),
			pass({ minutesLeft: 3 }),
			pass({ quarter: 3 }),
			pass({ kind: "run" }),
		];
		assert.strictEqual(value("late_pass_q4_trailing_2min_comp_pct", plays), 0);
	});

	test("the half minute is a part of the two minutes and the first half has no deficit condition", () => {
		const plays = [
			pass({ minutesLeft: 0.4, intendedYds: 20 }),
			pass({ minutesLeft: 1.5, intendedYds: 6 }),
			pass({ quarter: 2, scoreDiff: 10, intendedYds: 8 }),
		];
		assert.strictEqual(value("late_pass_q4_trailing_30s_air_yds", plays), 20);
		assert.strictEqual(value("late_pass_q4_trailing_2min_air_yds", plays), 13);
		assert.strictEqual(value("late_pass_q2_2min_air_yds", plays), 8);
	});

	test("interceptions and yards per attempt are measured per attempt", () => {
		const plays = [
			pass({ interception: true, complete: false, yds: 0 }),
			pass({ yds: 12 }),
		];
		assert.strictEqual(value("late_pass_q4_trailing_2min_int_rate", plays), 50);
		assert.strictEqual(
			value("late_pass_q4_trailing_2min_yds_per_attempt", plays),
			6,
		);
	});
});
