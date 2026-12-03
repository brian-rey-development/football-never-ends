import { pickPlayer } from "@fne/football/sim";
import { makeSeededRandom } from "@fne/kernel";
import { afterAll, assert, beforeAll, describe, test } from "vitest";
import {
	collectLog,
	LOG_COLUMNS,
	type SnapLogData,
} from "../../../analysis/calibration-football/snapLog.ts";
import {
	columnIndex,
	readerFor,
} from "../../../analysis/calibration-football/rowReader.ts";
import { TWO_MINUTE_WARNING_TIME } from "@fne/football/sim";
import { genTwoTeams, setUp, type LateGameSetup } from "./gameSimTestUtils.ts";
import type { GameSim } from "@fne/football/sim";

const SEED = 24;
const originalRandom = Math.random;
const NEVER_STOPS = 0;
const ALWAYS_STOPS = 0.9999;
const PLAY_SECONDS = 5;
const QUICK_NEXT_SNAP_SECONDS = 8;
const KNEEL_SECONDS = 42;

beforeAll(async () => {
	Math.random = makeSeededRandom(SEED);
	await genTwoTeams();
});
afterAll(() => {
	Math.random = originalRandom;
});

type Label = "running" | "stopped";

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
	score_differential: "0",
	posteam_timeouts_remaining: "3",
	defteam_timeouts_remaining: "3",
	drive_start_transition: "PUNT",
	drive_quarter_start: "4",
	drive_game_clock_start: "10:00",
};

const nflLabel = async (
	snap: Partial<Record<(typeof LOG_COLUMNS)[number], string>>,
	seconds: number,
	nextSeconds: number,
) => {
	async function* rows() {
		yield row({
			...PLAY,
			...snap,
			quarter_seconds_remaining: String(seconds),
		});
		yield row({
			...PLAY,
			play_type: "run",
			quarter_seconds_remaining: String(nextSeconds),
		});
	}
	const data: SnapLogData = { snaps: [], gameIds: [] };
	await collectLog(rows(), 2024, data);
	return data.snaps[0]?.clockClass;
};

const SCRIMMAGE_YARDS = 4;

const picks = (game: GameSim, playType: "run" | "pass") => {
	game.updatePlayersOnField(playType);
	return {
		p: pickPlayer(game, game.field.o),
		d: pickPlayer(game, game.field.d),
	};
};

const run = (game: GameSim) => {
	const { p } = picks(game, "run");
	game.currentPlay.addEvent({ type: "rus", p, yds: SCRIMMAGE_YARDS });
	return PLAY_SECONDS;
};

const dropback = (game: GameSim) => {
	const { p, d } = picks(game, "pass");
	game.currentPlay.addEvent({ type: "dropback", qb: p, pbw: new Map() });
	game.currentPlay.addEvent({
		type: "pss",
		qb: p,
		target: p,
		defender: d,
		airYds: 0,
	});
	return { p, d };
};

type Outcome = {
	name: string;
	expected: Label;
	playType: "run" | "pass" | "kneel";
	play?: (game: GameSim) => number;
	random: number;
	setup?: Partial<LateGameSetup>;
	warningNotYetHappened?: boolean;
	nfl: {
		snap: Partial<Record<(typeof LOG_COLUMNS)[number], string>>;
		seconds: number;
		next: number;
	};
};

const OUTCOMES: Outcome[] = [
	{
		name: "a run in bounds",
		expected: "running",
		playType: "run",
		play: run,
		random: NEVER_STOPS,
		nfl: { snap: { play_type: "run" }, seconds: 600, next: 560 },
	},
	{
		name: "a run out of bounds, which the next snap within ten seconds shows",
		expected: "stopped",
		playType: "run",
		play: run,
		random: ALWAYS_STOPS,
		nfl: {
			snap: { play_type: "run", out_of_bounds: "1" },
			seconds: 600,
			next: 600 - QUICK_NEXT_SNAP_SECONDS,
		},
	},
	{
		name: "a completion",
		expected: "running",
		playType: "pass",
		play: (game) => {
			const { p } = dropback(game);
			game.currentPlay.addEvent({
				type: "pssCmp",
				qb: p,
				target: p,
				yds: SCRIMMAGE_YARDS,
			});
			return PLAY_SECONDS;
		},
		random: NEVER_STOPS,
		nfl: {
			snap: { play_type: "pass", complete_pass: "1" },
			seconds: 600,
			next: 560,
		},
	},
	{
		name: "an incompletion",
		expected: "stopped",
		playType: "pass",
		play: (game) => {
			dropback(game);
			game.currentPlay.addEvent({ type: "pssInc", defender: undefined });
			return PLAY_SECONDS;
		},
		random: NEVER_STOPS,
		nfl: { snap: { play_type: "pass" }, seconds: 600, next: 560 },
	},
	{
		name: "a sack",
		expected: "running",
		playType: "pass",
		play: (game) => {
			const { p, d } = dropback(game);
			game.currentPlay.addEvent({
				type: "sk",
				qb: p,
				p: d,
				ol: undefined,
				yds: -SCRIMMAGE_YARDS,
			});
			return PLAY_SECONDS;
		},
		random: NEVER_STOPS,
		nfl: { snap: { play_type: "pass", sack: "1" }, seconds: 600, next: 560 },
	},
	{
		name: "an interception",
		expected: "stopped",
		playType: "pass",
		play: (game) => {
			const { p, d } = dropback(game);
			game.currentPlay.addEvent({
				type: "possessionChange",
				subtype: "turnover",
				yds: 0,
			});
			game.currentPlay.addEvent({
				type: "int",
				qb: p,
				defender: d,
				ydsReturn: 0,
			});
			return PLAY_SECONDS;
		},
		random: NEVER_STOPS,
		nfl: {
			snap: { play_type: "pass", interception: "1" },
			seconds: 600,
			next: 560,
		},
	},
	{
		name: "a lost fumble",
		expected: "stopped",
		playType: "run",
		play: (game) => {
			const { p, d } = picks(game, "run");
			game.currentPlay.addEvent({ type: "rus", p, yds: SCRIMMAGE_YARDS });
			game.currentPlay.addEvent({
				type: "fmb",
				pFumbled: p,
				pForced: d,
				yds: 0,
			});
			game.currentPlay.addEvent({
				type: "possessionChange",
				subtype: "turnover",
				yds: 0,
			});
			game.currentPlay.addEvent({
				type: "fmbRec",
				pFumbled: p,
				pRecovered: d,
				lost: true,
				yds: 0,
			});
			return PLAY_SECONDS;
		},
		random: NEVER_STOPS,
		nfl: {
			snap: { play_type: "run", fumble_lost: "1" },
			seconds: 600,
			next: 560,
		},
	},
	{
		name: "a penalty",
		expected: "stopped",
		playType: "run",
		play: (game) => {
			const seconds = run(game);
			const { p } = picks(game, "run");
			game.currentPlay.addEvent({
				type: "penalty",
				p,
				automaticFirstDown: false,
				name: "Holding",
				penYds: 10,
				spotYds: undefined,
				t: game.field.o,
				tackOn: false,
			});
			return seconds;
		},
		random: NEVER_STOPS,
		nfl: { snap: { play_type: "run", penalty: "1" }, seconds: 600, next: 560 },
	},
	{
		name: "a kneel",
		expected: "running",
		playType: "kneel",
		random: NEVER_STOPS,
		nfl: { snap: { play_type: "qb_kneel" }, seconds: 600, next: 560 },
	},
	{
		name: "a run from 2:03 to 1:58, which the warning stops for every play",
		expected: "running",
		playType: "run",
		play: run,
		random: NEVER_STOPS,
		setup: { clock: 2.05 },
		warningNotYetHappened: true,
		nfl: { snap: { play_type: "run" }, seconds: 123, next: 80 },
	},
	{
		name: "a kneel that crosses the warning",
		expected: "running",
		playType: "kneel",
		random: NEVER_STOPS,
		setup: { clock: 2.3 },
		warningNotYetHappened: true,
		nfl: { snap: { play_type: "qb_kneel" }, seconds: 138, next: 100 },
	},
];

const TIED_LATE: LateGameSetup = {
	quarters: 4,
	offensePts: 7,
	defensePts: 7,
	scrimmage: 40,
	clock: 8,
};

const simLabel = async (outcome: Outcome) => {
	const clockStops: boolean[] = [];
	const game = await setUp({
		...TIED_LATE,
		...outcome.setup,
		onPlay: ({ clockStopped }) => clockStops.push(clockStopped),
	});
	game.clockState.twoMinuteWarningHappened = !outcome.warningNotYetHappened;
	game.getPlayType = () => outcome.playType;
	if (outcome.play) {
		game.doRun = () => outcome.play!(game);
		game.doPass = () => outcome.play!(game);
	}
	Math.random = () => outcome.random;
	try {
		game.simPlay();
	} finally {
		Math.random = makeSeededRandom(SEED);
	}
	return clockStops.at(-1) ? "stopped" : "running";
};

describe("the clock label of a snap", () => {
	test.each(OUTCOMES)(
		"$name is $expected in the NFL log",
		async ({ expected, nfl }) => {
			assert.strictEqual(
				await nflLabel(nfl.snap, nfl.seconds, nfl.next),
				expected,
			);
		},
	);

	test.each(OUTCOMES)("$name is $expected in the sim", async (outcome) => {
		assert.strictEqual(await simLabel(outcome), outcome.expected);
	});
});

describe("a kneel", () => {
	const LEADING_AT_TWO_THIRTY: LateGameSetup = {
		quarters: 4,
		offensePts: 10,
		defensePts: 3,
		scrimmage: 40,
		clock: 2.3,
	};

	const kneel = async (timeouts: [number, number]) => {
		const game = await setUp({ ...LEADING_AT_TWO_THIRTY, timeouts });
		game.clockState.twoMinuteWarningHappened = false;
		game.getPlayType = () => "kneel";
		Math.random = () => NEVER_STOPS;
		try {
			game.simPlay();
		} finally {
			Math.random = makeSeededRandom(SEED);
		}
		return game;
	};

	test("that no one stops fires the warning at the time it ends, a kneel taking 42 seconds", async () => {
		const game = await kneel([0, 0]);
		assert.isTrue(game.clockState.twoMinuteWarningHappened);
		assert.closeTo(
			game.clockState.clock,
			LEADING_AT_TWO_THIRTY.clock - KNEEL_SECONDS / 60,
			0.1,
		);
	});

	test("that a timeout follows gets its time back and leaves the clock above the warning, which has not been reached", async () => {
		const game = await kneel([3, 3]);
		assert.strictEqual(
			game.clockState.timeouts[0] + game.clockState.timeouts[1],
			5,
		);
		assert.isAbove(game.clockState.clock, TWO_MINUTE_WARNING_TIME);
		assert.isFalse(game.clockState.twoMinuteWarningHappened);
	});
});
