import { assert, describe, test } from "vitest";
import { RED_ZONE_METRICS, tripsOf } from "./redZoneMetrics.ts";
import type { Dataset, Play } from "./types.ts";

const play = (overrides: Partial<Play>): Play => ({
	down: 1,
	toGo: 10,
	kind: "run",
	intendedYds: undefined,
	complete: false,
	interception: false,
	yds: 0,
	yardsToGoal: 70,
	quarter: 1,
	minutesLeft: 10,
	scoreDiff: 0,
	td: false,
	drive: "d1",
	period: 0,
	passerId: undefined,
	rusherId: undefined,
	targetId: undefined,
	teamGame: "g1",
	team: "A",
	...overrides,
});

const dataset = (
	plays: Play[],
	twoPoints: Dataset["twoPoints"] = [],
): Dataset => ({
	plays,
	fourthDowns: [],
	games: [],
	nullifiedSnaps: 0,
	twoPoints,
	snapLog: [],
	gameIds: [],
});

const value = (id: string, data: Dataset) =>
	RED_ZONE_METRICS.find((m) => m.id === id)!.compute(data);

const DRIVES = [
	[
		play({ drive: "a", yardsToGoal: 18 }),
		play({ drive: "a", yardsToGoal: 8, td: true }),
	],
	[
		play({ drive: "b", yardsToGoal: 15 }),
		play({ drive: "b", yardsToGoal: 12 }),
	],
	[
		play({ drive: "c", yardsToGoal: 60 }),
		play({ drive: "c", yardsToGoal: 30 }),
	],
	[
		play({ drive: "d", yardsToGoal: 9, toGo: 9 }),
		play({ drive: "d", yardsToGoal: 2, toGo: 2, td: true }),
	],
].flat();

describe("tripsOf", () => {
	test("groups snaps by drive and flags red zone, goal-to-go and scores", () => {
		const trips = tripsOf(DRIVES);
		assert.deepEqual(
			trips.map((t) => [t.redZone, t.goalToGo, t.td]),
			[
				[true, true, true],
				[true, false, false],
				[false, false, false],
				[true, true, true],
			],
		);
	});
});

describe("red zone metrics", () => {
	test("red zone touchdown rate counts only drives that reached the 20", () => {
		const result = value("redzone_td_rate", dataset(DRIVES));
		assert.closeTo(result.value!, (2 / 3) * 100, 1e-9);
		assert.strictEqual(result.n, 3);
	});

	test("goal-to-go touchdown rate counts only drives that reached goal-to-go", () => {
		const result = value("goal_to_go_td_rate", dataset(DRIVES));
		assert.strictEqual(result.value, 100);
		assert.strictEqual(result.n, 2);
	});

	test("two-point success is the share of tries that scored", () => {
		const tries = [
			{ team: "A", success: true },
			{ team: "A", success: false },
			{ team: "B", success: false },
			{ team: "B", success: false },
		];
		assert.strictEqual(
			value("two_point_success", dataset([], tries)).value,
			25,
		);
	});
});
