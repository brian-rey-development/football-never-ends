import { averageKicker } from "../fourthDownChoice.ts";
import {
	averageKickerMakeProbability,
	forcedPlay,
	shouldNeverPunt,
	type OvertimeState,
	type RuleState,
} from "../fourthDownRules.ts";
import { GameSim } from "./GameSim.ts";
import { Play } from "./Play.ts";
import { kickoffAfterEndOfPeriod } from "./periods.ts";
import { afterEach, assert, beforeAll, describe, test, vi } from "vitest";
import { makeGame } from "./testing/game.ts";

const NFL_PERIODS = 4;
const NEVER_PLAY_RESULTS = new Set(["punt", "fieldGoal", "fieldGoalLate"]);
const MAX_CURVE_ERROR = 0.04;
const CURVE_YARD_LIMIT = 70;

const state = (overrides: Partial<RuleState>): RuleState => ({
	down: 4,
	quarter: NFL_PERIODS,
	numPeriods: NFL_PERIODS,
	minutesLeft: 10,
	quarterMinutes: 15,
	scoreDiff: 0,
	probMakeFieldGoal: 0.8,
	periodEndsWithKickoff: true,
	suddenDeath: false,
	overtimeState: undefined,
	timeouts: 3,
	...overrides,
});

describe("forcedPlay", () => {
	test("needs a touchdown only when trailing by more than a field goal late", () => {
		assert.strictEqual(
			forcedPlay(state({ scoreDiff: -4, minutesLeft: 1.5 })),
			"go",
		);
		assert.isUndefined(
			forcedPlay(
				state({ scoreDiff: -3, minutesLeft: 1.5, probMakeFieldGoal: 0.2 }),
			),
		);
		assert.isUndefined(
			forcedPlay(
				state({ scoreDiff: -4, minutesLeft: 2.5, probMakeFieldGoal: 0.2 }),
			),
		);
	});

	test("needs a touchdown in overtime's second possession when trailing by more than three", () => {
		assert.strictEqual(
			forcedPlay(
				state({
					quarter: 5,
					scoreDiff: -7,
					minutesLeft: 8,
					overtimeState: "secondPossession",
				}),
			),
			"go",
		);
	});

	test("scales strategy windows with the quarter length but not the end of period kick", () => {
		const short = { quarterMinutes: 5, scoreDiff: -7 };
		assert.strictEqual(forcedPlay(state({ ...short, minutesLeft: 0.6 })), "go");
		assert.isUndefined(forcedPlay(state({ ...short, minutesLeft: 0.8 })));
		const long = { quarterMinutes: 30, scoreDiff: -7 };
		assert.strictEqual(forcedPlay(state({ ...long, minutesLeft: 3.9 })), "go");
		assert.isUndefined(forcedPlay(state({ ...long, minutesLeft: 4.2 })));
		assert.strictEqual(
			forcedPlay(state({ quarterMinutes: 30, minutesLeft: 0.1, scoreDiff: 3 })),
			"fieldGoalLate",
		);
	});

	test("kicks the end of period field goal on any down", () => {
		assert.strictEqual(
			forcedPlay(state({ down: 1, minutesLeft: 0.1, quarter: 2 })),
			"fieldGoalLate",
		);
	});

	test("does not force anything before fourth down in the open game", () => {
		assert.isUndefined(forcedPlay(state({ down: 2, minutesLeft: 3 })));
	});
});

describe("shouldNeverPunt", () => {
	test("never punts when trailing in overtime", () => {
		assert.isTrue(
			shouldNeverPunt(state({ quarter: 5, scoreDiff: -3, minutesLeft: 9 })),
		);
		assert.isFalse(
			shouldNeverPunt(state({ quarter: 5, scoreDiff: 3, minutesLeft: 9 })),
		);
	});

	test("never punts when the opponent could kneel out the clock", () => {
		assert.isTrue(
			shouldNeverPunt(state({ scoreDiff: -3, minutesLeft: 1, timeouts: 0 })),
		);
		assert.isFalse(
			shouldNeverPunt(state({ scoreDiff: -3, minutesLeft: 1, timeouts: 3 })),
		);
		assert.isFalse(shouldNeverPunt(state({ scoreDiff: -3, minutesLeft: 8 })));
		assert.isFalse(shouldNeverPunt(state({ scoreDiff: 3, minutesLeft: 1 })));
	});
});

describe("league-average make curve", () => {
	let game: GameSim;

	beforeAll(() => {
		game = makeGame();
	});

	test("follows the simulated average kicker", () => {
		const kicker = game.team[0].depth.K[0]!;
		const average = averageKicker(kicker);
		for (let yards = 1; yards <= CURVE_YARD_LIMIT; yards += 1) {
			const simulated = Math.max(
				0,
				game.rules.probMadeFieldGoal(average, 100 - yards),
			);
			assert.closeTo(
				averageKickerMakeProbability(yards),
				simulated,
				MAX_CURVE_ERROR,
				`${yards} yards`,
			);
		}
	});
});

describe("getPlayType matches the shared rule predicate", () => {
	const CLOCKS = [0.1, 1, 1.9, 2.1, 5, 5.9, 6.1, 10];
	const SCORE_DIFFS = [-9, -8, -7, -4, -3, -2, -1, 0, 1, 2, 3, 4, 6, 8, 9];
	const MAKE_PROBS = [0.02, 0.3, 0.5, 0.69, 0.7, 0.9, 0.95];
	const YARDS_TO_GOAL = [8, 35, 60];
	const OVERTIME_STATES: OvertimeState[] = [
		"firstPossession",
		"secondPossession",
		"bothTeamsPossessed",
	];

	afterEach(() => {
		vi.restoreAllMocks();
	});

	const setUp = (
		quarter: number,
		overtimeState: OvertimeState,
		quarterLength: number,
	) => {
		const game = makeGame({ settings: { quarterLength } });
		game.awaitingKickoff = undefined;
		game.field.o = 0;
		game.field.d = 1;
		game.field.down = 4;
		game.field.toGo = 6;
		game.team[0].stat.ptsQtrs = Array.from({ length: quarter }, () => 0);
		game.team[1].stat.ptsQtrs = Array.from({ length: quarter }, () => 0);
		game.overtimes = Math.max(quarter - NFL_PERIODS, 0);
		game.overtimeState = quarter > NFL_PERIODS ? overtimeState : undefined;
		return game;
	};

	const tally: Record<string, number> = {};

	const check = (
		quarter: number,
		overtimeState: OvertimeState,
		quarterLength: number,
	) => {
		const game = setUp(quarter, overtimeState, quarterLength);
		for (const clock of CLOCKS) {
			for (const scoreDiff of SCORE_DIFFS) {
				for (const yardsToGoal of YARDS_TO_GOAL) {
					for (const probMakeFieldGoal of MAKE_PROBS) {
						game.team[0].stat.pts = 20 + scoreDiff;
						game.team[1].stat.pts = 20;
						game.clockState.clock = clock * (quarterLength / 15);
						game.field.scrimmage = 100 - yardsToGoal;
						game.rules.probMadeFieldGoal = () => probMakeFieldGoal;
						game.currentPlay = new Play(game);
						const expected = forcedPlay(
							state({
								quarter,
								quarterMinutes: quarterLength,
								minutesLeft: game.clockState.clock,
								scoreDiff,
								probMakeFieldGoal,
								periodEndsWithKickoff: kickoffAfterEndOfPeriod(game, quarter),
								suddenDeath: game.settings.overtimeType === "suddenDeath",
								overtimeState: game.overtimeState,
							}),
						);
						const label = JSON.stringify({
							quarter,
							clock: game.clockState.clock,
							scoreDiff,
							yardsToGoal,
							probMakeFieldGoal,
							overtimeState: game.overtimeState,
							quarterLength,
						});
						const actual = game.getPlayType();
						tally[String(expected)] = (tally[String(expected)] ?? 0) + 1;
						if (actual === "kneel") {
							assert.isAbove(scoreDiff, 0, label);
							continue;
						}
						if (expected === "go") {
							assert.notInclude([...NEVER_PLAY_RESULTS], actual, label);
						} else if (expected !== undefined) {
							assert.strictEqual(actual, expected, label);
						} else {
							assert.notStrictEqual(actual, "fieldGoalLate", label);
						}
					}
				}
			}
		}
	};

	test("regulation periods", () => {
		vi.spyOn(Math, "random").mockReturnValue(0.999);
		for (const quarter of [2, 4]) {
			check(quarter, undefined, 15);
		}
	});

	test("overtime in every possession state", () => {
		vi.spyOn(Math, "random").mockReturnValue(0.999);
		for (const overtimeState of OVERTIME_STATES) {
			check(5, overtimeState, 15);
		}
	});

	test("covers every forced outcome", () => {
		vi.spyOn(Math, "random").mockReturnValue(0.999);
		for (const key of Object.keys(tally)) {
			delete tally[key];
		}
		for (const quarter of [2, 4]) {
			check(quarter, undefined, 15);
		}
		for (const overtimeState of OVERTIME_STATES) {
			check(5, overtimeState, 15);
		}
		for (const outcome of ["go", "fieldGoal", "fieldGoalLate", "undefined"]) {
			assert.isAbove(tally[outcome] ?? 0, 0, outcome);
		}
	});

	test("short and long quarters", () => {
		vi.spyOn(Math, "random").mockReturnValue(0.999);
		for (const quarterLength of [5, 30]) {
			check(4, undefined, quarterLength);
		}
	});
});
