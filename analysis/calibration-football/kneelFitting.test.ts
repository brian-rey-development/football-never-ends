import { assert, describe, test } from "vitest";
import {
	KNEEL_TIMEOUT_LEAD_LIMIT,
	canKneelOutClock,
	kneelsToRunOutClock,
} from "@fne/football/sim";
import {
	COLUMNS,
	bestLimit,
	disagreements,
	profile,
	toSnap,
	type KneelSnap,
} from "./kneelFitting.ts";
import { columnIndex, readerFor } from "./rowReader.ts";

const INDEX = columnIndex(COLUMNS, COLUMNS);
const row = (values: Partial<Record<(typeof COLUMNS)[number], string>>) =>
	readerFor(
		COLUMNS.map((c) => values[c] ?? ""),
		INDEX,
	);
const KNEEL_ROW = {
	season_type: "REG",
	play_type: "qb_kneel",
	qb_kneel: "1",
	down: "1",
	yardline_100: "60",
	qtr: "4",
	quarter_seconds_remaining: "90",
	score_differential: "10",
	defteam_timeouts_remaining: "2",
};

describe("toSnap", () => {
	test("reads a kneel of a leading offense in the last six minutes", () => {
		assert.deepEqual(toSnap(row(KNEEL_ROW), 2024), {
			season: 2024,
			minutesLeft: 1.5,
			down: 1,
			scrimmage: 40,
			lead: 10,
			defenseLeft: 2,
			kneel: true,
		});
	});

	test("leaves out what is not a snap of a leading offense in the window", () => {
		const left = [
			{ season_type: "POST" },
			{ qtr: "3" },
			{ score_differential: "0" },
			{ score_differential: "-3" },
			{ quarter_seconds_remaining: "361" },
			{ two_point_attempt: "1" },
			{ play_type: "kickoff", qb_kneel: "0" },
			{ defteam_timeouts_remaining: "" },
		];
		for (const change of left) {
			assert.isUndefined(toSnap(row({ ...KNEEL_ROW, ...change }), 2024));
		}
	});

	test("a run is a snap that is not a kneel", () => {
		const snap = toSnap(
			row({ ...KNEEL_ROW, play_type: "run", qb_kneel: "0" }),
			2024,
		);
		assert.isFalse(snap!.kneel);
	});
});

describe("the limit that disagrees with the fewest snaps", () => {
	const spot = { minutesLeft: 1.5, down: 1, scrimmage: 60, defenseLeft: 3 };

	const season = (trueLimit: number): KneelSnap[] =>
		Array.from({ length: 30 }, (_, i) => ({
			...spot,
			season: 2024,
			lead: 5 + i,
			kneel: canKneelOutClock({
				minutesLeft: spot.minutesLeft,
				down: spot.down,
				scrimmage: spot.scrimmage,
				lead: 5 + i,
				timeoutsLeft: spot.defenseLeft,
				limit: trueLimit,
			}),
		}));

	test("the spot separates counting the defense's timeouts from not counting them, or the test says nothing", () => {
		const kneels = (numTimeouts: number) =>
			kneelsToRunOutClock({
				minutesLeft: spot.minutesLeft,
				down: spot.down,
				numTimeouts,
			});
		assert.isUndefined(kneels(spot.defenseLeft));
		assert.isDefined(kneels(0));
	});

	test("recovers the limit a season was made with, and moves with it", () => {
		for (const trueLimit of [12, 17, 22]) {
			const best = bestLimit(season(trueLimit));
			assert.strictEqual(best.limit, trueLimit);
			assert.strictEqual(best.errors, 0);
		}
	});

	test("counts the snaps a limit gets wrong", () => {
		const snaps = season(17);
		assert.strictEqual(disagreements(snaps, 17), 0);
		assert.strictEqual(disagreements(snaps, 20), 3);
		assert.strictEqual(disagreements(snaps, 14), 3);
	});

	test("at the sim's limit it is the decision the sim makes", () => {
		const snaps = season(KNEEL_TIMEOUT_LEAD_LIMIT);
		assert.strictEqual(disagreements(snaps, KNEEL_TIMEOUT_LEAD_LIMIT), 0);
		assert.isTrue(
			profile(snaps).some(({ limit }) => limit === KNEEL_TIMEOUT_LEAD_LIMIT),
		);
	});
});
