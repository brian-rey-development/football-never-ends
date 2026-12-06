import { makeSeededRandom } from "@fne/kernel";
import { afterAll, afterEach, assert, beforeAll, describe, test } from "vitest";
import g from "../../worker/util/g.ts";
import {
	genTwoTeams,
	setUp,
	type LateGameSetup as Setup,
} from "./gameSimTestUtils.ts";
import {
	Play,
	isHurryUp,
	timeoutAdjustment,
	timeoutLag,
	desperationPassShare,
} from "@fne/football/sim";
import { GameSim } from "@fne/football/sim";
import {
	ESTIMATED_SECONDS_PER_KNEEL,
	SECONDS_PER_MINUTE,
	timeoutRate,
	CLOCK_KEEPER_PACE,
	STEADY_PACE,
	TIMEOUT_LAG,
	clockPhase,
	timeRemainingAfterKneels,
	DESPERATION_OVERTIME_PASS_SHARE,
	DESPERATION_PASS_SHARES,
	CHASE_PACE,
	type ChaseCell,
} from "@fne/football/sim";
import { readText } from "./calibrationNode.ts";
import {
	drawMatchup,
	genLeague,
	initGameSim as initLeagueGame,
} from "./calibrationLeague.ts";
import { parseTargets } from "../../../analysis/calibration-football/targets.ts";
import { mean } from "../harness/stats.ts";

const SEEDS = {
	teams: 16,
	hurryUp: 17,
	timeouts: 18,
	windows: 19,
	seededGames: 20,
	desperation: 21,
	keeper: 22,
	warning: 23,
	chase: 24,
};
const SNAPS = 300;
const originalRandom = Math.random;
const TARGETS_URL = new URL(
	"../../../analysis/calibration-football/targets.json",
	import.meta.url,
);

const variance = (values: readonly number[]) => {
	const centre = mean(values);
	return (
		values.reduce((sum, v) => sum + (v - centre) ** 2, 0) / (values.length - 1)
	);
};

beforeAll(async () => {
	Math.random = makeSeededRandom(SEEDS.teams);
	await genTwoTeams();
});

const reseed = (seed: number) => () => {
	Math.random = makeSeededRandom(seed);
};

afterAll(() => {
	Math.random = originalRandom;
});

const ALWAYS_DRAWS = 0;
const RUNNING_PLAY = {
	stopped: false,
	dt: 0,
	kneel: false,
	runoff: 0,
};
const TRAILING_LATE: Setup = {
	quarters: 4,
	offensePts: 3,
	defensePts: 10,
	scrimmage: 40,
	clock: 1,
	timeouts: [3, 3],
};

const withRandom = <T>(value: number, run: () => T): T => {
	const seeded = Math.random;
	Math.random = () => value;
	try {
		return run();
	} finally {
		Math.random = seeded;
	}
};

const timeoutsCalled = async (
	timeouts: [number, number],
	clock = 1,
	pointsAfterPlay = 0,
) => {
	const game = await setUp({
		quarters: 4,
		offensePts: 3,
		defensePts: 10,
		scrimmage: 40,
		clock,
		timeouts: [...timeouts],
	});
	const snap = game.timeoutSnap();
	game.team[0].stat.pts += pointsAfterPlay;
	withRandom(ALWAYS_DRAWS, () => game.maybeCallTimeout(snap, RUNNING_PLAY));
	return (
		timeouts[0] +
		timeouts[1] -
		game.clockState.timeouts[0] -
		game.clockState.timeouts[1]
	);
};

describe("hurry up", () => {
	beforeAll(reseed(SEEDS.hurryUp));

	test("a leading offense past midfield in the fourth quarter does not hurry up", async () => {
		const game = await setUp({
			quarters: 4,
			offensePts: 17,
			defensePts: 10,
			scrimmage: 60,
			clock: 1.5,
		});
		assert.isFalse(isHurryUp(game.clockSituation()));
	});

	test("a tied or trailing offense in the fourth quarter does", async () => {
		for (const offensePts of [10, 3]) {
			const game = await setUp({
				quarters: 4,
				offensePts,
				defensePts: 10,
				scrimmage: 30,
				clock: 1.5,
			});
			assert.isTrue(
				isHurryUp(game.clockSituation()),
				`offense has ${offensePts}`,
			);
		}
	});

	test("the end of the first half hurries up only past midfield, whatever the score", async () => {
		const past = await setUp({
			quarters: 2,
			offensePts: 17,
			defensePts: 10,
			scrimmage: 60,
			clock: 1.5,
		});
		const behind = await setUp({
			quarters: 2,
			offensePts: 17,
			defensePts: 10,
			scrimmage: 30,
			clock: 1.5,
		});
		assert.isTrue(isHurryUp(past.clockSituation()));
		assert.isFalse(isHurryUp(behind.clockSituation()));
	});

	test("a leading offense runs the clock at the steady pace and a trailing one hurries", async () => {
		const secondsPerCompletion = async (offensePts: number) => {
			let total = 0;
			for (let i = 0; i < SNAPS; i += 1) {
				const game = await setUp({
					quarters: 4,
					offensePts,
					defensePts: 10,
					scrimmage: 60,
					clock: 1.9,
				});
				game.getPlayType = () => "pass";
				game.rules.probComplete = () => 1;
				game.rules.probInt = () => 0;
				game.rules.probSack = () => 0;
				game.rules.probScramble = () => 0;
				game.currentPlay = new Play(game);
				game.simPlay();
				total += (1.9 - game.clockState.clock) * SECONDS_PER_MINUTE;
			}
			return total / SNAPS;
		};
		const leading = await secondsPerCompletion(17);
		const trailing = await secondsPerCompletion(3);
		assert.isAbove(leading, trailing + 5);
	});
});

describe("hurry up at the snap", () => {
	beforeAll(reseed(SEEDS.hurryUp));

	test("the runoff after a play follows the hurry-up state the play started in, not the state it left", async () => {
		const game = await setUp({
			quarters: 4,
			offensePts: 3,
			defensePts: 10,
			scrimmage: 40,
			clock: 1.5,
		});
		assert.isTrue(isHurryUp(game.clockSituation()));
		game.team[0].stat.pts = 17;
		assert.isFalse(isHurryUp(game.clockSituation()));
		const runoffs = (hurry: boolean) =>
			Array.from({ length: SNAPS }, () =>
				game.rules.drawRunoff("run", hurry, false),
			);
		assert.isBelow(mean(runoffs(true)), mean(runoffs(false)));
	});
});

describe("the offense that leads late", () => {
	beforeAll(reseed(SEEDS.keeper));

	const LEADING_AT_ONE_MINUTE: Setup = {
		quarters: 4,
		offensePts: 10,
		defensePts: 3,
		scrimmage: 40,
		clock: 1,
	};
	const SECONDS_TOLERANCE = 1 / SECONDS_PER_MINUTE;

	test("its runoff comes from the keeper pace and a trailing offense's from the hurry-up", async () => {
		const leading = await setUp(LEADING_AT_ONE_MINUTE);
		const runoff = (keeper: boolean) =>
			withRandom(ALWAYS_DRAWS, () =>
				leading.rules.drawRunoff("run", false, keeper),
			);
		assert.closeTo(
			runoff(true),
			CLOCK_KEEPER_PACE.run.minSeconds / SECONDS_PER_MINUTE,
			SECONDS_TOLERANCE,
		);
		assert.closeTo(
			runoff(false),
			STEADY_PACE.run.minSeconds / SECONDS_PER_MINUTE,
			SECONDS_TOLERANCE,
		);
	});

	test("simPlay hands drawRunoff the keeper flag for a leader and not for a trailing team", async () => {
		const flags = async (offensePts: number, defensePts: number) => {
			const game = await setUp({
				...LEADING_AT_ONE_MINUTE,
				offensePts,
				defensePts,
			});
			const seen: boolean[] = [];
			const drawRunoff = game.rules.drawRunoff;
			game.rules.drawRunoff = (playType, hurry, keeper) => {
				seen.push(keeper);
				return drawRunoff(playType, hurry, keeper);
			};
			game.simPlay();
			return seen;
		};
		assert.deepEqual(await flags(10, 3), [true]);
		assert.deepEqual(await flags(3, 10), [false]);
	});

	test("a punt by a leader is not a keeper snap, whatever the clock", async () => {
		const game = await setUp({ ...LEADING_AT_ONE_MINUTE, scrimmage: 30 });
		game.field.down = 4;
		game.getPlayType = () => "punt";
		const seen: boolean[] = [];
		const drawRunoff = game.rules.drawRunoff;
		game.rules.drawRunoff = (playType, hurry, keeper) => {
			seen.push(keeper);
			return drawRunoff(playType, hurry, keeper);
		};
		game.simPlay();
		assert.deepEqual(seen, [false]);
	});
});

describe("the offense that trails in the final quarter", () => {
	beforeAll(reseed(SEEDS.chase));

	const TRAILING_TWO_SCORES: Setup = {
		quarters: 4,
		offensePts: 3,
		defensePts: 17,
		scrimmage: 40,
		clock: 4.5,
	};
	const SECONDS_TOLERANCE = 1 / SECONDS_PER_MINUTE;

	const cellsSeen = async (setup: Setup) => {
		const game = await setUp(setup);
		game.getPlayType = () => "run";
		const seen: (ChaseCell | undefined)[] = [];
		const drawRunoff = game.rules.drawRunoff;
		game.rules.drawRunoff = (playType, hurry, keeper, chase) => {
			seen.push(chase);
			return drawRunoff(playType, hurry, keeper, chase);
		};
		game.simPlay();
		return seen;
	};

	test("simPlay hands drawRunoff the deficit and minute of the snap, and none to a leader or inside the hurry-up window", async () => {
		assert.deepEqual(await cellsSeen(TRAILING_TWO_SCORES), [
			{ deficit: 1, bucket: 3 },
		]);
		assert.deepEqual(
			await cellsSeen({
				...TRAILING_TWO_SCORES,
				offensePts: 17,
				defensePts: 3,
			}),
			[undefined],
		);
		assert.deepEqual(await cellsSeen({ ...TRAILING_TWO_SCORES, clock: 2.5 }), [
			undefined,
		]);
	});

	test("its runoff comes from the chase pace of its cell", async () => {
		const game = await setUp(TRAILING_TWO_SCORES);
		const cell = { deficit: 1, bucket: 3 };
		const runoff = withRandom(ALWAYS_DRAWS, () =>
			game.rules.drawRunoff("run", false, false, cell),
		);
		assert.closeTo(
			runoff,
			(CHASE_PACE[1]?.[3]?.minSeconds ?? Number.NaN) / SECONDS_PER_MINUTE,
			SECONDS_TOLERANCE,
		);
	});
});

describe("the two-minute warning", () => {
	beforeAll(reseed(SEEDS.warning));

	const BEFORE_WARNING: Setup = {
		quarters: 4,
		offensePts: 3,
		defensePts: 10,
		scrimmage: 40,
		clock: 2.05,
	};
	const TRIALS = 400;
	const Z_SCORE = 4;
	const PASS_SHARE = 0.5;

	const stopShare = async (clock: number) => {
		const clockStops: boolean[] = [];
		const game = await setUp({
			...BEFORE_WARNING,
			clock,
			onPlay: ({ clockStopped }) => clockStops.push(clockStopped),
		});
		// Only scrimmage plays, so no kickoff or kick follows a play and lands in one arm
		game.getPlayType = () => (Math.random() < PASS_SHARE ? "pass" : "run");
		let stops = 0;
		for (let i = 0; i < TRIALS; i += 1) {
			game.clockState.twoMinuteWarningHappened = false;
			game.clockState.isClockRunning = true;
			game.clockState.clock = clock;
			game.field.o = 0;
			game.field.d = 1;
			game.field.down = 1;
			game.field.toGo = 10;
			game.field.scrimmage = 40;
			game.team[0].stat.pts = 3;
			game.team[1].stat.pts = 10;
			game.clockState.timeouts = [0, 0];
			game.simPlay();
			stops += clockStops.at(-1) ? 1 : 0;
		}
		return stops / TRIALS;
	};

	test("a snap that runs into it is labelled by the play, as a snap that does not", async () => {
		const into = await stopShare(2.05);
		const away = await stopShare(3.5);
		const pooled = (into + away) / 2;
		const standardError = Math.sqrt((2 * pooled * (1 - pooled)) / TRIALS);
		assert.isBelow(Math.abs(into - away), Z_SCORE * standardError);
	});

	test("a timeout drawn in the gap that runs into it is called just before it, not dropped", async () => {
		const game = await setUp({ ...BEFORE_WARNING, timeouts: [3, 3] });
		game.clockState.twoMinuteWarningHappened = false;
		const snap = game.timeoutSnap();
		const play = { stopped: false, dt: 0, kneel: false, runoff: 0.5 };
		const adjustment = withRandom(0.999, () =>
			timeoutAdjustment(game, snap, play),
		);
		const headroom = BEFORE_WARNING.clock - 2;
		assert.closeTo(adjustment!, -headroom, 1e-9);
		game.clockState.clock = 2.5;
		const early = withRandom(0.999, () => timeoutAdjustment(game, snap, play));
		assert.isBelow(early!, -headroom);
	});
});

describe("timeouts after a snap", () => {
	beforeAll(reseed(SEEDS.timeouts));

	test("a team with none left calls none", async () => {
		assert.strictEqual(await timeoutsCalled([0, 0]), 0);
	});

	test("at most one timeout follows a snap, even when both sides would call", async () => {
		assert.strictEqual(await timeoutsCalled([3, 3]), 1);
	});

	test("the offense is the first to call, then the defense", async () => {
		const offense = await setUp({
			quarters: 4,
			offensePts: 3,
			defensePts: 10,
			scrimmage: 40,
			clock: 1,
			timeouts: [3, 0],
		});
		const snap = offense.timeoutSnap();
		withRandom(ALWAYS_DRAWS, () =>
			offense.maybeCallTimeout(snap, RUNNING_PLAY),
		);
		assert.deepEqual(offense.clockState.timeouts, [2, 0]);
	});

	test("a snap that scores or ends the period draws nothing", async () => {
		assert.strictEqual(await timeoutsCalled([3, 3], 1, 6), 0);
		assert.strictEqual(await timeoutsCalled([3, 3], 0), 0);
	});

	test("a snap a penalty nullified draws nothing, and neither does one that ends overtime", async () => {
		const nullified = await setUp(TRAILING_LATE);
		const snap = nullified.timeoutSnap();
		nullified.currentPlay.nullifiedByPenalty = true;
		withRandom(ALWAYS_DRAWS, () =>
			nullified.maybeCallTimeout(snap, RUNNING_PLAY),
		);
		const over = await setUp(TRAILING_LATE);
		const overSnap = over.timeoutSnap();
		over.overtimeState = "over";
		withRandom(ALWAYS_DRAWS, () =>
			over.maybeCallTimeout(overSnap, RUNNING_PLAY),
		);
		assert.deepEqual(nullified.clockState.timeouts, TRAILING_LATE.timeouts);
		assert.deepEqual(over.clockState.timeouts, TRAILING_LATE.timeouts);
	});

	test("a timeout names the side that called it as it was at the snap, even after an interception turned the ball over", async () => {
		const game = await setUp(TRAILING_LATE);
		const snap = game.timeoutSnap();
		game.field.o = snap.defense;
		game.field.d = snap.offense;
		const events: { type: string; offense?: boolean; t?: number }[] = [];
		game.playByPlay.logEvent = (event) => events.push(event);
		const offenseRate = timeoutRate(snap.situation, "offense", "stopped", 3);
		const defenseRate = timeoutRate(snap.situation, "defense", "stopped", 3);
		assert.isAbove(defenseRate, 0);
		withRandom(offenseRate + defenseRate / 2, () =>
			game.maybeCallTimeout(snap, {
				stopped: true,
				dt: 0,
				kneel: false,
				runoff: 0,
			}),
		);
		const timeout = events.find((e) => e.type === "timeout");
		assert.strictEqual(timeout?.t, snap.defense);
		assert.isFalse(timeout?.offense);
	});

	test("a timeout says it stopped the clock only when the clock was running", async () => {
		const toStopClock = async (stopped: boolean) => {
			const game = await setUp(TRAILING_LATE);
			const snap = game.timeoutSnap();
			const events: { type: string; toStopClock?: boolean }[] = [];
			game.playByPlay.logEvent = (event) => events.push(event);
			withRandom(ALWAYS_DRAWS, () =>
				game.maybeCallTimeout(snap, {
					stopped,
					dt: 0,
					kneel: false,
					runoff: 0,
				}),
			);
			return events.find((e) => e.type === "timeout")?.toStopClock;
		};
		assert.isTrue(await toStopClock(false));
		assert.isFalse(await toStopClock(true));
	});

	const lagCeiling = (phase: number) =>
		TIMEOUT_LAG[phase]!.maxSeconds / SECONDS_PER_MINUTE / g.get("pace");

	test("a timeout on a running clock lets part of the runoff go first, never more than the runoff", async () => {
		const game = await setUp(TRAILING_LATE);
		const snap = game.timeoutSnap();
		const lagMinutes = (play: {
			stopped: boolean;
			kneel: boolean;
			runoff: number;
		}) => withRandom(0.999, () => timeoutLag(game, snap, play));
		const maxLag = lagCeiling(clockPhase(snap.situation));
		assert.isAbove(maxLag, 0);
		assert.closeTo(
			lagMinutes({ stopped: false, kneel: false, runoff: 1 }),
			maxLag,
			0.02,
		);
		assert.closeTo(
			lagMinutes({ stopped: false, kneel: false, runoff: 0.05 }),
			0.05,
			1e-9,
		);
		assert.strictEqual(
			lagMinutes({ stopped: true, kneel: false, runoff: 1 }),
			0,
		);
		assert.strictEqual(
			lagMinutes({ stopped: false, kneel: true, runoff: 1 }),
			0,
		);
	});

	test("the lag is the one for the clock at the snap, not the clock once the play has run", async () => {
		const game = await setUp({ ...TRAILING_LATE, clock: 2.05 });
		const snap = game.timeoutSnap();
		game.clockState.clock = 1.9;
		const lag = withRandom(0.999, () =>
			timeoutLag(game, snap, { stopped: false, kneel: false, runoff: 1 }),
		);
		assert.isAbove(clockPhase(snap.situation), 0);
		assert.notStrictEqual(
			clockPhase(snap.situation),
			clockPhase(game.clockSituation()),
		);
		assert.closeTo(lag, lagCeiling(clockPhase(snap.situation)), 0.02);
	});

	test("a snap that draws no timeout takes one draw from the stream, so the lag does not tie the seeded stream to the snaps that call none", async () => {
		const game = await setUp(TRAILING_LATE);
		const snap = game.timeoutSnap();
		let draws = 0;
		const random = Math.random;
		Math.random = () => {
			draws += 1;
			return 0.999;
		};
		try {
			game.maybeCallTimeout(snap, {
				stopped: false,
				dt: 0,
				kneel: false,
				runoff: 1,
			});
		} finally {
			Math.random = random;
		}
		assert.strictEqual(draws, 1);
		assert.deepEqual(game.clockState.timeouts, TRAILING_LATE.timeouts);
	});

	test("a timeout whose lag is as long as the time left is not called, because the clock runs out first", async () => {
		const call = async (clock: number) => {
			const game = await setUp({ ...TRAILING_LATE, clock, timeouts: [3, 3] });
			const snap = game.timeoutSnap();
			const draws = [ALWAYS_DRAWS, 0.999];
			const random = Math.random;
			Math.random = () => draws.shift() ?? 0.999;
			try {
				game.maybeCallTimeout(snap, {
					stopped: false,
					dt: 0,
					kneel: false,
					runoff: 1,
				});
			} finally {
				Math.random = random;
			}
			return { left: game.clockState.timeouts, clock: game.clockState.clock };
		};
		const tooLate = await call(0.05);
		assert.deepEqual(tooLate.left, [3, 3]);
		assert.strictEqual(tooLate.clock, 0.05);
		const inTime = await call(1);
		assert.notDeepEqual(inTime.left, [3, 3]);
	});

	test("the clock a called timeout leaves is the clock before it less the lag", async () => {
		const game = await setUp(TRAILING_LATE);
		const snap = game.timeoutSnap();
		const before = game.clockState.clock;
		const adjustment = withRandom(ALWAYS_DRAWS, () =>
			game.maybeCallTimeout(snap, {
				stopped: false,
				dt: 0,
				kneel: false,
				runoff: 0.5,
			}),
		);
		assert.closeTo(before - game.clockState.clock, -adjustment, 1e-9);
		assert.isAtMost(adjustment, 0);
	});

	test("a timeout right after a kneel gives back the run-off the kneel took, which is the time getNumKneelsToRunOutClock counts on", async () => {
		const game = await setUp(TRAILING_LATE);
		const snap = game.timeoutSnap();
		const kneelMinutes = ESTIMATED_SECONDS_PER_KNEEL / SECONDS_PER_MINUTE;
		const [counted] = timeRemainingAfterKneels({
			minutesLeft: game.clockState.clock,
			nextDown: game.field.down,
			lastDown: game.field.down,
			numTimeouts: 1,
		});
		game.clockState.clock -= kneelMinutes;
		const refund = withRandom(ALWAYS_DRAWS, () =>
			game.maybeCallTimeout(snap, {
				stopped: false,
				dt: kneelMinutes,
				kneel: true,
				runoff: 0,
			}),
		);
		assert.closeTo(game.clockState.clock, counted!, 1e-9);
		assert.isAbove(refund, 0);
	});
});

describe("windows scale with the quarter length", () => {
	beforeAll(reseed(SEEDS.windows));

	const DEFAULT_QUARTER_MINUTES = 15;

	afterEach(() => {
		g.setWithoutSavingToDB("quarterLength", DEFAULT_QUARTER_MINUTES);
	});

	const hurries = async (quarterLength: number, clock: number) => {
		g.setWithoutSavingToDB("quarterLength", quarterLength);
		const game = await setUp({
			quarters: 4,
			offensePts: 3,
			defensePts: 10,
			scrimmage: 30,
			clock,
		});
		return isHurryUp(game.clockSituation());
	};

	test("the hurry-up window is three minutes of a 15 minute quarter", async () => {
		assert.isFalse(await hurries(5, 1.2));
		assert.isTrue(await hurries(5, 0.8));
		assert.isTrue(await hurries(30, 5.5));
		assert.isFalse(await hurries(30, 6.5));
	});
});

describe("seeded games", () => {
	const GAMES = 240;
	// The 240 games take about 2.4 seconds in isolation, so this leaves a wide margin
	const WATCH_TIMEOUT_MS = 40_000;
	const HALF_TIMEOUTS = 3;
	const MOST_HALVES_SHARE = 0.9;
	// As in timeoutsLeft of lateMetrics.ts, the first snap in the window that is not tied counts, so a game tied at the window's start counts from the first snap that breaks the tie and a game that is level to the end is left out
	const WINDOW_MINUTES = 2.5;
	const FULL_ALLOWANCE = 3;
	const MOST_GAMES_SHARE = 0.85;
	// The sim leaves a team about 0.1 timeouts above the NFL's 1.67 (1.75 on the 6000 game bench, 1.72 to 1.85 over the 240 game samples here), which three standard errors of the two samples allow, and they passed 10 of the seeds 20 to 29
	const Z_SCORE = 3;
	const FIRST_HALF_LAST_QUARTER = 2;
	const LAST_REGULATION_QUARTER = 4;

	type Tally = {
		negativeClock: number;
		badTimeouts: string[];
		warnings: Map<string, number>;
		trailingLeft: number[];
	};

	// Overtime resets the warning, so each overtime period counts as its own
	const periodOf = (quarter: number) => {
		if (quarter > LAST_REGULATION_QUARTER) {
			return `overtime ${quarter}`;
		}
		return quarter <= FIRST_HALF_LAST_QUARTER ? "first half" : "second half";
	};

	const quarterOf = (game: GameSim) => game.team[0].stat.ptsQtrs.length;

	const checkTimeouts = (
		tally: Tally,
		label: string,
		before: readonly number[],
		game: GameSim,
		sameQuarter: boolean,
	) => {
		for (const t of [0, 1] as const) {
			const left = game.clockState.timeouts[t];
			const grew = sameQuarter && left > before[t]!;
			if (left < 0 || left > HALF_TIMEOUTS || grew) {
				tally.badTimeouts.push(`${label} team ${t}: ${before[t]} to ${left}`);
			}
		}
	};

	const watchGame = async (
		tally: Tally,
		gameIndex: number,
		numTeams: number,
	) => {
		const { sim: game } = await initLeagueGame(drawMatchup(numTeams));
		const simPlay = game.simPlay.bind(game);
		let reachedWindow = false;
		game.simPlay = () => {
			const trailing = game.team[0].stat.pts < game.team[1].stat.pts ? 0 : 1;
			const level = game.team[0].stat.pts === game.team[1].stat.pts;
			if (
				!reachedWindow &&
				!level &&
				quarterOf(game) === 4 &&
				game.clockState.clock <= WINDOW_MINUTES
			) {
				reachedWindow = true;
				tally.trailingLeft.push(game.clockState.timeouts[trailing]!);
			}
			const quarterBefore = quarterOf(game);
			const before = [...game.clockState.timeouts];
			const warnedBefore = game.clockState.twoMinuteWarningHappened;
			simPlay();
			const quarter = quarterOf(game);
			tally.negativeClock += game.clockState.clock < 0 ? 1 : 0;
			checkTimeouts(
				tally,
				`game ${gameIndex}`,
				before,
				game,
				quarter === quarterBefore,
			);
			if (!warnedBefore && game.clockState.twoMinuteWarningHappened) {
				const half = periodOf(quarter);
				const key = `${gameIndex}:${half}`;
				tally.warnings.set(key, (tally.warnings.get(key) ?? 0) + 1);
			}
		};
		game.run();
	};

	const tally: Tally = {
		negativeClock: 0,
		badTimeouts: [],
		warnings: new Map(),
		trailingLeft: [],
	};

	// Games between teams drawn from a generated league, as the bench plays them. The two fixed teams of genTwoTeams leave their trailing side 0.3 timeouts fewer (1.53 over 556 games against 1.85, 1.75 and 1.79 over three league samples), which says something about that pair and not about the sim.
	beforeAll(async () => {
		reseed(SEEDS.seededGames)();
		const numTeams = await genLeague();
		for (let i = 0; i < GAMES; i += 1) {
			await watchGame(tally, i, numTeams);
		}
	}, WATCH_TIMEOUT_MS);
	afterAll(genTwoTeams);

	test("teams reach the last 2:30 with the timeouts the NFL's trailing teams have, not the nearly full allowance a sim without earlier timeouts leaves them", async () => {
		const target = parseTargets(JSON.parse(await readText(TARGETS_URL)))
			.metrics["timeouts_left_q4_trailing"]!;
		const values = tally.trailingLeft;
		const centre = mean(values);
		const simSe = Math.sqrt(variance(values) / values.length);
		assert.isAbove(values.length, GAMES * MOST_GAMES_SHARE);
		assert.isBelow(centre, FULL_ALLOWANCE - 0.5);
		assert.closeTo(
			centre,
			target.value!,
			Z_SCORE * Math.hypot(target.se ?? 0, simSe),
		);
	});

	test("the clock never goes negative", () => {
		assert.strictEqual(tally.negativeClock, 0);
	});

	test("timeouts never go below 0, never increase within a quarter and stay within a half's allowance", () => {
		assert.deepEqual(tally.badTimeouts, []);
	});

	test("the two minute warning fires once in each half it fires in, and in most halves", () => {
		for (const [half, count] of tally.warnings) {
			assert.strictEqual(count, 1, `half ${half}`);
		}
		const regulation = [...tally.warnings.keys()].filter(
			(key) => !key.includes("overtime"),
		);
		assert.isAtLeast(regulation.length, GAMES * 2 * MOST_HALVES_SHARE);
	});
});

describe("desperation passing", () => {
	beforeAll(reseed(SEEDS.desperation));

	const passShareAt = async (
		quarters: number,
		ptsDown: number,
		clock: number,
		scrimmage = 40,
	) => {
		const game = await setUp({
			quarters,
			offensePts: 0,
			defensePts: ptsDown,
			scrimmage,
			clock,
		});
		return desperationPassShare(game, ptsDown, quarters);
	};

	test("each tier returns its own share", async () => {
		assert.strictEqual(
			await passShareAt(4, 3, 1.5),
			DESPERATION_PASS_SHARES[0],
		);
		assert.strictEqual(
			await passShareAt(4, 10, 2.5),
			DESPERATION_PASS_SHARES[1],
		);
		assert.strictEqual(
			await passShareAt(4, 20, 3.5),
			DESPERATION_PASS_SHARES[2],
		);
		assert.strictEqual(
			await passShareAt(4, 30, 5.5),
			DESPERATION_PASS_SHARES[3],
		);
	});

	test("a later tier wins when a snap fits two", async () => {
		assert.strictEqual(
			await passShareAt(4, 10, 1.5),
			DESPERATION_PASS_SHARES[1],
		);
	});

	test("overtime uses its own share and only when trailing", async () => {
		assert.strictEqual(
			await passShareAt(5, 3, 5),
			DESPERATION_OVERTIME_PASS_SHARE,
		);
		assert.isUndefined(await passShareAt(5, 0, 5));
	});

	test("there is no desperation before the final period, outside its window or at the goal line", async () => {
		assert.isUndefined(await passShareAt(3, 10, 1));
		assert.isUndefined(await passShareAt(4, 3, 2.5));
		assert.isUndefined(await passShareAt(4, 3, 1.5, 98));
	});
});
