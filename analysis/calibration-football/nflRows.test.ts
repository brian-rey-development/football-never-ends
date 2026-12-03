import { assert, describe, test } from "vitest";
import {
	REQUIRED_COLUMNS,
	nflColumnIndex,
	isNullifiedScrimmageSnap,
	readerFor,
	toFourthDown,
	toPlay,
} from "./nflRows.ts";

const INDEX = nflColumnIndex(REQUIRED_COLUMNS);

const row = (
	values: Partial<Record<(typeof REQUIRED_COLUMNS)[number], string>>,
) =>
	readerFor(
		REQUIRED_COLUMNS.map((c) => values[c] ?? ""),
		INDEX,
	);

const PASS = {
	play_type: "pass",
	down: "2",
	ydstogo: "7",
	yardline_100: "60",
	qtr: "2",
	quarter_seconds_remaining: "600",
	score_differential: "0",
	complete_pass: "1",
	air_yards: "12",
	yards_gained: "15",
	posteam: "KC",
	game_id: "g1",
	passer_player_id: "qb1",
	receiver_player_id: "wr1",
};

describe("toPlay", () => {
	test("reads a completed pass with its air yards", () => {
		const { play } = toPlay(row(PASS), 2024);
		assert.include(play!, {
			kind: "pass",
			complete: true,
			intendedYds: 12,
			yds: 15,
			team: "2024|KC",
		});
	});

	test("accepts every flag encoding nflverse has used", () => {
		for (const flag of ["1", "1.0", "TRUE"]) {
			const { play } = toPlay(row({ ...PASS, complete_pass: flag }), 2024);
			assert.isTrue(play!.complete, flag);
		}
		assert.isFalse(
			toPlay(row({ ...PASS, complete_pass: "0" }), 2024).play!.complete,
		);
	});

	test("drops a play with no yards instead of treating it as zero", () => {
		const result = toPlay(row({ ...PASS, yards_gained: "NA" }), 2024);
		assert.isUndefined(result.play);
		assert.isTrue(result.missingYards);
	});

	test("a sack keeps zero yards and a sack with a fumble is aborted", () => {
		const sack = toPlay(
			row({ ...PASS, sack: "1", yards_gained: "-7" }),
			2024,
		).play!;
		assert.deepEqual([sack.kind, sack.yds], ["sack", 0]);
		const aborted = toPlay(
			row({ ...PASS, sack: "1", fumble: "1" }),
			2024,
		).play!;
		assert.strictEqual(aborted.kind, "aborted");
	});

	test("a scramble is a dropback with real yards", () => {
		const { play } = toPlay(
			row({ ...PASS, play_type: "run", qb_scramble: "1", yards_gained: "6" }),
			2024,
		);
		assert.deepEqual([play!.kind, play!.yds], ["scramble", 6]);
	});

	test("kneels, spikes and special teams are not scrimmage plays", () => {
		assert.isUndefined(toPlay(row({ ...PASS, qb_kneel: "1" }), 2024).play);
		assert.isUndefined(toPlay(row({ ...PASS, play_type: "punt" }), 2024).play);
	});
});

describe("isNullifiedScrimmageSnap", () => {
	const NO_PLAY = { play_type: "no_play", penalty: "1", down: "1" };

	test("counts a no_play row with a penalty and a down", () => {
		assert.isTrue(
			isNullifiedScrimmageSnap(
				row({ ...NO_PLAY, desc: "PENALTY on KC, False Start" }),
			),
		);
	});

	test("a defensive or offensive pass interference no-play row is nullified, not a play", () => {
		const dpi = {
			...PASS,
			...NO_PLAY,
			desc: "(Shotgun) 17-J.Allen pass incomplete short right to 0-K.Coleman. PENALTY on ARI-23-S.Murphy-Bunting, Defensive Pass Interference, 6 yards, enforced at BUF 30 - No Play.",
			yards_gained: "0",
		};
		assert.isTrue(isNullifiedScrimmageSnap(row(dpi)));
		assert.isUndefined(toPlay(row(dpi), 2024).play);
		const opi = {
			...dpi,
			desc: "(Shotgun) 8-L.Jackson pass short left to 4-Z.Flowers. PENALTY on BAL-7-R.Bateman, Offensive Pass Interference, 10 yards, enforced at BAL 48 - No Play.",
		};
		assert.isTrue(isNullifiedScrimmageSnap(row(opi)));
	});

	test("a punt or field goal formation penalty is not a scrimmage snap", () => {
		for (const desc of [
			"(Field Goal formation) PENALTY on DAL, Delay of Game, 5 yards - No Play.",
			"(11:06) 16-T.Zentner punts 43 yards to BAL 15. PENALTY on BAL, Running Into the Kicker - No Play.",
		]) {
			assert.isFalse(isNullifiedScrimmageSnap(row({ ...NO_PLAY, desc })));
		}
	});

	test("ignores special teams, timeouts and rows without a down", () => {
		assert.isFalse(
			isNullifiedScrimmageSnap(
				row({ ...NO_PLAY, desc: "(Punt formation) PENALTY on KC" }),
			),
		);
		assert.isFalse(
			isNullifiedScrimmageSnap(
				row({ ...NO_PLAY, down: "NA", desc: "Timeout" }),
			),
		);
		assert.isFalse(
			isNullifiedScrimmageSnap(row({ ...NO_PLAY, penalty: "0", desc: "x" })),
		);
	});

	test("a spot foul that nflverse keeps as a play is not nullified", () => {
		const spot = {
			...PASS,
			penalty: "1",
			desc: "Roughing the Passer, 15 yards",
		};
		assert.isFalse(isNullifiedScrimmageSnap(row(spot)));
		assert.isDefined(toPlay(row(spot), 2024).play);
	});
});

describe("toFourthDown", () => {
	test("reads the choice, distance and conversion", () => {
		const fourth = toFourthDown(
			row({
				play_type: "run",
				down: "4",
				ydstogo: "1",
				yardline_100: "30",
				fourth_down_converted: "1",
			}),
		);
		assert.deepEqual(fourth, {
			toGo: 1,
			yardsToGoal: 30,
			choice: "go",
			converted: true,
		});
	});

	test("ignores other downs and unknown play types", () => {
		assert.isUndefined(
			toFourthDown(
				row({ play_type: "run", down: "3", ydstogo: "1", yardline_100: "30" }),
			),
		);
		assert.isUndefined(
			toFourthDown(
				row({
					play_type: "kickoff",
					down: "4",
					ydstogo: "1",
					yardline_100: "30",
				}),
			),
		);
	});
});
