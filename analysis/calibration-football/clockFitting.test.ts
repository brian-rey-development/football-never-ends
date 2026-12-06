import { assert, describe, test } from "vitest";
import {
	fitChasePace,
	fitClockKeeperPace,
	fitClockKeeperRunning,
	censoredMean,
	fitClockRunning,
	fitDesperation,
	fitHurryUpMinutes,
	fitTimeoutLag,
	fitTiming,
	hurrySnaps,
	warningReachMinutes,
	MIN_CELL_SAMPLE,
	NO_MINIMUM,
} from "./clockFitting.ts";
import type { ClockSnap } from "./clockSnaps.ts";
import type { Play } from "./types.ts";

const basePlay: Play = {
	down: 1,
	toGo: 10,
	kind: "run",
	intendedYds: undefined,
	complete: false,
	interception: false,
	yds: 0,
	yardsToGoal: 60,
	quarter: 4,
	minutesLeft: 1.5,
	scoreDiff: -3,
	td: false,
	drive: "d",
	period: 2024,
	passerId: undefined,
	rusherId: undefined,
	targetId: undefined,
	teamGame: "g",
	team: "t",
};

const snap = (
	play: Partial<Play>,
	rest: Partial<ClockSnap> = {},
): ClockSnap => ({
	play: { ...basePlay, ...play },
	gapSeconds: 25,
	outOfBounds: false,
	otherStop: false,
	offenseTimeout: false,
	defenseTimeout: false,
	offenseTimeouts: 3,
	defenseTimeouts: 3,
	...rest,
});

const DRAWS = {
	run: [0.85, 0.85, 0.85],
	completion: [0.75, 0.75, 0.75],
	sack: [0.98, 0.98, 0.98],
};

const FIXTURE = { label: "fixture", min: NO_MINIMUM };
const EARLY = { quarter: 1, minutesLeft: 8 };
const LATE = { quarter: 2, minutesLeft: 1 };

describe("fitClockRunning", () => {
	const run = (when: Partial<Play>, rest: Partial<ClockSnap>) =>
		snap({ kind: "run", ...when }, rest);

	test("going out of bounds takes only the share of the gap it saves, so early in a game the draw stays near one", () => {
		const snaps = [
			...Array.from({ length: 9 }, () => run(EARLY, { gapSeconds: 40 })),
			run(EARLY, { outOfBounds: true, gapSeconds: 36 }),
		];
		assert.closeTo(fitClockRunning(snaps, NO_MINIMUM).run[0]!, 0.99, 1e-9);
	});

	test("late in a half a snap that goes out of bounds saves nearly its whole gap, so the draw falls", () => {
		const snaps = [
			run(LATE, { gapSeconds: 24 }),
			run(LATE, { outOfBounds: true, gapSeconds: 8 }),
		];
		assert.closeTo(
			fitClockRunning(snaps, NO_MINIMUM).run[2]!,
			1 - 0.5 * (1 - 8 / 24),
			1e-3,
		);
	});

	test("penalties, touchdowns, timeouts and snaps that end the drive are not counted", () => {
		const snaps = [
			run(EARLY, { gapSeconds: 30 }),
			run(EARLY, { outOfBounds: true, gapSeconds: 3, offenseTimeout: true }),
			run(EARLY, { outOfBounds: true, gapSeconds: 3, otherStop: true }),
			run({ ...EARLY, td: true }, { outOfBounds: true, gapSeconds: 3 }),
			run(EARLY, { outOfBounds: true, gapSeconds: undefined }),
		];
		// One counted snap and none out of bounds: half a snap out of bounds is assumed, not none
		assert.closeTo(
			fitClockRunning(snaps, NO_MINIMUM).run[0]!,
			1 - 0.5 / 1.5,
			1e-3,
		);
	});

	test("completions and sacks have their own draws", () => {
		const completion = (rest: Partial<ClockSnap>) =>
			snap({ ...LATE, kind: "pass", complete: true }, rest);
		const fit = fitClockRunning(
			[
				completion({ gapSeconds: 20 }),
				completion({ outOfBounds: true, gapSeconds: 0 }),
				snap({ ...LATE, kind: "sack" }),
			],
			NO_MINIMUM,
		);
		assert.closeTo(fit.completion[2]!, 0.5, 1e-9);
		assert.closeTo(fit.sack[2]!, 1 - 0.5 / 1.5, 1e-3);
	});
});

describe("fitClockKeeperRunning", () => {
	test("a phase that saw no run go out of bounds is still under one, as a draw of one would forbid it", () => {
		const inBounds = Array.from({ length: 40 }, () =>
			snap({ quarter: 4, scoreDiff: 3, minutesLeft: 1, kind: "run" }),
		);
		const draw = fitClockKeeperRunning(inBounds, NO_MINIMUM)[2]!;
		assert.closeTo(draw, 1 - 0.5 / 40.5, 1e-3);
	});

	const KEEPING = { quarter: 4, scoreDiff: 3, minutesLeft: 1 };

	test("counts only the runs of an offense that leads in the final period", () => {
		const snaps = [
			snap({ ...KEEPING, kind: "run" }, { gapSeconds: 24 }),
			snap({ ...KEEPING, kind: "run" }, { outOfBounds: true, gapSeconds: 8 }),
			snap({ ...KEEPING, scoreDiff: -3, kind: "run" }, { outOfBounds: true }),
			snap({ ...KEEPING, scoreDiff: 30, kind: "run" }, { outOfBounds: true }),
			snap({ ...KEEPING, quarter: 2, kind: "run" }, { outOfBounds: true }),
			snap({ ...KEEPING, kind: "pass", complete: true }, { outOfBounds: true }),
		];
		assert.closeTo(
			fitClockKeeperRunning(snaps, NO_MINIMUM)[2]!,
			1 - 0.5 * (1 - 8 / 24),
			1e-3,
		);
	});

	test("a phase with fewer runs than the minimum is an error", () => {
		const few = [snap({ ...KEEPING, kind: "run" }, { gapSeconds: 40 })];
		assert.throws(
			() => fitClockKeeperRunning(few, MIN_CELL_SAMPLE),
			/clock keeper runs/,
		);
	});
});

const KEEPER_DRAWS = [0.99, 0.99, 0.99];

describe("fitClockKeeperPace", () => {
	test("divides a run's gap by the keeper draw the sim uses for it and not by the all-team draw", () => {
		const runs = Array.from({ length: 4 }, () =>
			snap(
				{ quarter: 4, scoreDiff: 3, minutesLeft: 8, kind: "run" },
				{ gapSeconds: 30 },
			),
		);
		const dropbacks = Array.from({ length: 4 }, () =>
			snap(
				{
					quarter: 4,
					scoreDiff: 3,
					minutesLeft: 8,
					kind: "pass",
					complete: true,
				},
				{ gapSeconds: 30 },
			),
		);
		const all = [...runs, ...dropbacks];
		const keeperStops = fitClockKeeperPace(all, DRAWS, [0.5, 0.5, 0.5], 1);
		const keeperStays = fitClockKeeperPace(all, DRAWS, [1, 1, 1], 1);
		assert.isAbove(keeperStops.run.minSeconds, keeperStays.run.minSeconds);
	});

	const KEEPING = { quarter: 4, scoreDiff: 3, minutesLeft: 8 };

	test("fits the gaps of a leading offense and ignores a trailing one", () => {
		const leading = Array.from({ length: 4 }, () =>
			snap({ ...KEEPING, kind: "run" }, { gapSeconds: 40 }),
		);
		const trailing = Array.from({ length: 4 }, () =>
			snap({ ...KEEPING, scoreDiff: -3, kind: "run" }, { gapSeconds: 10 }),
		);
		const dropbacks = Array.from({ length: 4 }, () =>
			snap({ ...KEEPING, kind: "pass", complete: true }, { gapSeconds: 38 }),
		);
		const pace = fitClockKeeperPace(
			[...leading, ...trailing, ...dropbacks],
			DRAWS,
			KEEPER_DRAWS,
			NO_MINIMUM,
		);
		assert.isAbove(pace.run.minSeconds, 30);
		assert.isAbove(pace.dropback.minSeconds, 30);
	});

	test("leaves out gaps the two-minute warning can cut short", () => {
		const late = Array.from({ length: 4 }, () =>
			snap({ ...KEEPING, minutesLeft: 2.5, kind: "run" }, { gapSeconds: 5 }),
		);
		assert.throws(
			() => fitClockKeeperPace(late, DRAWS, KEEPER_DRAWS, 1),
			/clock keeper/,
		);
	});
});

describe("fitChasePace", () => {
	const WINDOW = { half: 2, game: 3 };
	const NO_OUT_OF_BOUNDS = {
		run: [1, 1, 1],
		completion: [1, 1, 1],
		sack: [1, 1, 1],
	};
	const run = (scoreDiff: number, minutesLeft: number, gapSeconds: number) =>
		snap({ quarter: 4, scoreDiff, minutesLeft, kind: "run" }, { gapSeconds });
	const centre = ({
		minSeconds,
		maxSeconds,
	}: {
		minSeconds: number;
		maxSeconds: number;
	}) => (minSeconds + maxSeconds) / 2;
	const fill = (gapSeconds: number) =>
		[-5, -12, -20].flatMap((diff) =>
			[10, 7, 5.5, 4.5, 3.5].map((minutes) => run(diff, minutes, gapSeconds)),
		);

	test("fits each deficit and minute from the trailing offense's gaps less the play", () => {
		const pace = fitChasePace(
			[...fill(40), run(-12, 3.5, 20), run(-12, 3.5, 20)],
			NO_OUT_OF_BOUNDS,
			WINDOW,
			NO_MINIMUM,
		);
		const play = 3;
		assert.closeTo(centre(pace[0]![0]!), 40 - play, 1);
		assert.isBelow(centre(pace[1]![4]!), centre(pace[1]![0]!));
	});

	test("leaves out a leader, the hurry-up window and other quarters", () => {
		const others = [
			run(7, 7, 5),
			run(-12, 2.5, 5),
			snap({ quarter: 3, scoreDiff: -12, minutesLeft: 7 }, { gapSeconds: 5 }),
		];
		const with_ = fitChasePace(
			[...fill(40), ...others],
			NO_OUT_OF_BOUNDS,
			WINDOW,
			NO_MINIMUM,
		);
		const without = fitChasePace(
			fill(40),
			NO_OUT_OF_BOUNDS,
			WINDOW,
			NO_MINIMUM,
		);
		assert.deepEqual(with_, without);
	});

	test("a cell with fewer snaps than the minimum is an error", () => {
		assert.throws(
			() => fitChasePace(fill(40), NO_OUT_OF_BOUNDS, WINDOW, 2),
			/chase deficit/,
		);
	});
});

describe("fitHurryUpMinutes", () => {
	const finalSnap = (minutesLeft: number, gapSeconds: number) =>
		snap({ quarter: 4, minutesLeft, scoreDiff: -3 }, { gapSeconds });
	const GAPS: [number, number][] = [
		[12, 40],
		[9, 40],
		[7.5, 38],
		[6.5, 36],
		[5.5, 34],
		[4.5, 33],
		[3.5, 31],
		[2.9, 22],
		[1.5, 20],
	];

	test("the window ends where the gap of the team behind crosses halfway between the steady gap and the last two minutes", () => {
		const snaps = GAPS.map(([minutes, gap]) => finalSnap(minutes, gap));
		assert.strictEqual(fitHurryUpMinutes(snaps, 4, NO_MINIMUM), 3);
	});

	test("a gap that the two-minute warning cut short says nothing about the pace and is left out", () => {
		const steady = [12, 9, 7.5, 6.5, 5.5, 4.5, 3.5, 2.9, 2.9, 2.9].map((m) =>
			finalSnap(m, 40),
		);
		const cut = Array.from({ length: 6 }, () => finalSnap(2.2, 13));
		const snaps = [...steady, ...cut, finalSnap(1.5, 20)];
		assert.strictEqual(fitHurryUpMinutes(snaps, 4, NO_MINIMUM), 2);
		const kept = snaps.filter((s) => s.gapSeconds !== 13);
		assert.strictEqual(fitHurryUpMinutes(kept, 4, NO_MINIMUM), 2);
	});

	test("snaps that go out of bounds or follow a timeout are left out", () => {
		const flat = GAPS.map(([minutes]) => finalSnap(minutes, 40));
		const last = finalSnap(1.5, 20);
		const behind = finalSnap(2.9, 40);
		const snaps = [
			...flat.filter((s) => s.play.minutesLeft !== 1.5),
			last,
			{ ...behind, outOfBounds: true, gapSeconds: 2 },
			{ ...behind, offenseTimeout: true, gapSeconds: 2 },
		];
		assert.strictEqual(fitHurryUpMinutes(snaps, 4, NO_MINIMUM), 2);
	});

	test("in the half only the snaps past midfield count, the ones isHurryUp applies to", () => {
		const half = (minutesLeft: number, gapSeconds: number, past: boolean) =>
			snap(
				{ quarter: 2, minutesLeft, scoreDiff: 7, yardsToGoal: past ? 40 : 60 },
				{ gapSeconds },
			);
		const snaps = [
			...GAPS.map(([minutes, gap]) => half(minutes, gap, true)),
			...GAPS.map(([minutes]) => half(minutes, 5, false)),
		];
		assert.strictEqual(fitHurryUpMinutes(snaps, 2, NO_MINIMUM), 3);
	});

	test("a window with fewer snaps than the minimum is an error, not a guess", () => {
		const snaps = GAPS.map(([minutes, gap]) => finalSnap(minutes, gap));
		assert.throws(() => fitHurryUpMinutes(snaps, 4, MIN_CELL_SAMPLE), /fewer/);
	});
});

describe("a gap the two-minute warning cut short", () => {
	const MEAN_GAP = 30;
	const MAX_GAP = 40;
	const STARTS = 2000;
	const GAP_STEPS = 21;
	const WARNING = 2;
	const SECONDS = 60;

	const observed = Array.from({ length: STARTS * GAP_STEPS }, (_, i) => {
		const start = WARNING + ((i % STARTS) + 0.5) / STARTS;
		const gap = 20 + Math.floor(i / STARTS);
		const cut = start - gap / SECONDS <= WARNING;
		return {
			seconds: cut ? (start - WARNING) * SECONDS : gap,
			cut,
		};
	});

	test("the mean of gaps that starts uniform in the minute above the warning is not biased by the cuts", () => {
		const plain =
			observed.reduce((sum, g) => sum + g.seconds, 0) / observed.length;
		const uncut = observed.filter((g) => !g.cut);
		const dropped = uncut.reduce((sum, g) => sum + g.seconds, 0) / uncut.length;
		assert.isBelow(plain, MEAN_GAP - 1);
		assert.isBelow(dropped, MEAN_GAP - 1);
		assert.closeTo(censoredMean(observed, MAX_GAP + 1), MEAN_GAP, 0.15);
	});

	test("with no cut gap it is the mean below the horizon", () => {
		const gaps = [10, 20, 30, 50].map((seconds) => ({ seconds, cut: false }));
		assert.strictEqual(censoredMean(gaps, 40), 25);
	});

	test("a cut gap counts as at least as long as it was seen", () => {
		const gaps = [
			{ seconds: 10, cut: false },
			{ seconds: 10, cut: true },
			{ seconds: 30, cut: false },
		];
		assert.closeTo(censoredMean(gaps, 40), 10 + (2 / 3) * 20, 1e-9);
	});

	const hurry = (minutesLeft: number) =>
		snap({ quarter: 4, minutesLeft, scoreDiff: -3 }, { gapSeconds: 30 });

	test("the timing fit keeps only the snaps that start where the warning cannot cut them, by their start and not by how they ended", () => {
		const base = Array.from({ length: MIN_CELL_SAMPLE }, () => hurry(1.5));
		assert.closeTo(warningReachMinutes(base), 0.5, 1e-9);
		const window = { half: 2, game: 3 };
		const kept = hurrySnaps(
			[...base, hurry(2.4), hurry(2.51), hurry(2.9)],
			window,
		).map((s) => s.play.minutesLeft);
		assert.deepEqual(
			kept.filter((m) => m > 2),
			[2.51, 2.9],
		);
	});
});

describe("fitTimeoutLag", () => {
	const called = (when: Partial<Play>, gapSeconds: number) =>
		snap(
			{ kind: "run", yds: 0, ...when },
			{ gapSeconds, offenseTimeout: true },
		);

	test("is the gap before a timeout on a running clock less the length of the play, one value for each phase", () => {
		const lag = fitTimeoutLag(
			[
				called(EARLY, 43),
				called(LATE, 11),
				snap({ ...EARLY }, { gapSeconds: 40 }),
			],
			NO_MINIMUM,
		);
		assert.deepEqual(lag[0], { minSeconds: 40, maxSeconds: 40 });
		assert.deepEqual(lag[2], { minSeconds: 8, maxSeconds: 8 });
	});

	test("when the lower end clips at zero the midpoint is still the sample mean, which is what the sim draws", () => {
		const midpointOf = (gaps: number[]) => {
			const [fit] = fitTimeoutLag(
				gaps.map((gap) => called(EARLY, gap)),
				NO_MINIMUM,
			);
			return (fit!.minSeconds + fit!.maxSeconds) / 2;
		};
		const SKEWED = [3, 3, 3, 33];
		const SPREAD = [13, 15, 17];
		assert.closeTo(midpointOf(SKEWED), 7.5, 0.5);
		assert.closeTo(midpointOf(SPREAD), 12, 0.5);
	});

	test("a phase with fewer snaps than the minimum is an error", () => {
		assert.throws(
			() => fitTimeoutLag([called(EARLY, 43)], MIN_CELL_SAMPLE),
			/phase 0/,
		);
	});

	test("leaves out a timeout after the clock stopped", () => {
		const lag = fitTimeoutLag(
			[
				called({ ...EARLY, kind: "pass", complete: false }, 6),
				called(EARLY, 43),
			],
			NO_MINIMUM,
		);
		assert.deepEqual(lag[0], { minSeconds: 40, maxSeconds: 40 });
	});
});

describe("the minimum sample", () => {
	test("a cell with fewer snaps than the minimum is an error", () => {
		const few = [snap({ kind: "run", ...EARLY }, { gapSeconds: 40 })];
		assert.throws(() => fitClockRunning(few, MIN_CELL_SAMPLE), /fewer/);
	});

	test("a cell with enough snaps in bounds and too few out of bounds is an error, because its share of the gap saved would rest on them", () => {
		const snaps = [
			...Array.from({ length: MIN_CELL_SAMPLE }, () =>
				snap({ kind: "run", ...EARLY }, { gapSeconds: 40 }),
			),
			snap({ kind: "run", ...EARLY }, { outOfBounds: true, gapSeconds: 8 }),
		];
		assert.throws(
			() => fitClockRunning(snaps, MIN_CELL_SAMPLE),
			/out of bounds/,
		);
	});
});

describe("the pace of gaps shorter than the play", () => {
	test("a negative mean gap clips to a zero pace and never to a negative maximum", () => {
		const timing = fitTiming(
			Array.from({ length: 5 }, () => snap({ kind: "run" }, { gapSeconds: 1 })),
			DRAWS,
			FIXTURE,
		);
		assert.strictEqual(timing.minSeconds, 0);
		assert.strictEqual(timing.maxSeconds, 0);
	});
});

describe("fitTiming", () => {
	test("stayRunning is the observed running share over the draw Play.ts already made", () => {
		const snaps = [
			...Array.from({ length: 6 }, () => snap({})),
			...Array.from({ length: 4 }, () => snap({}, { gapSeconds: 3 })),
		];
		const timing = fitTiming(snaps, DRAWS, FIXTURE);
		assert.closeTo(timing.stayRunning, 0.6 / 0.85, 0.001);
		assert.strictEqual(timing.minSeconds, 22);
		assert.strictEqual(timing.maxSeconds, 22);
	});

	test("a timeout after the play means the clock was running", () => {
		const timing = fitTiming(
			[
				snap({}, { gapSeconds: 3, offenseTimeout: true }),
				snap({}, { gapSeconds: 3, defenseTimeout: true }),
			],
			DRAWS,
			FIXTURE,
		);
		assert.strictEqual(timing.stayRunning, 1);
	});

	test("a share above what Play.ts leaves running is capped at 1", () => {
		const timing = fitTiming(
			Array.from({ length: 5 }, () => snap({})),
			DRAWS,
			FIXTURE,
		);
		assert.strictEqual(timing.stayRunning, 1);
	});
});

describe("fitDesperation", () => {
	const TIERS = 4;
	const TIER_SCORE_DIFFS = [-3, -10, -17, -25];
	const inTier = (tier: number, kind: "run" | "pass" = "run") =>
		snap({
			scoreDiff: TIER_SCORE_DIFFS[tier],
			minutesLeft: 1.5,
			kind,
			complete: true,
		});
	const everyTier = (rest: ClockSnap[] = []) => [
		...TIER_SCORE_DIFFS.map((_, tier) => inTier(tier)),
		...rest,
	];
	const overtime = (kind: "run" | "pass") =>
		snap({ scoreDiff: -3, quarter: 5, kind });

	test("a snap that fits two tiers counts only in the later one", () => {
		const fit = fitDesperation(
			everyTier([inTier(1, "pass"), overtime("run")]),
			TIERS,
			NO_MINIMUM,
		);
		assert.deepEqual(fit.shares, [0, 0.5, 0, 0]);
	});

	test("snaps inside the 3 and in other quarters are left out", () => {
		const fit = fitDesperation(
			everyTier([
				snap({ scoreDiff: -3, yardsToGoal: 2, kind: "pass" }),
				snap({ scoreDiff: -3, quarter: 3, kind: "pass" }),
				overtime("run"),
			]),
			TIERS,
			NO_MINIMUM,
		);
		assert.deepEqual(fit.shares, [0, 0, 0, 0]);
	});

	test("overtime shares come from trailing overtime snaps", () => {
		const fit = fitDesperation(
			everyTier([overtime("pass"), overtime("run")]),
			TIERS,
			NO_MINIMUM,
		);
		assert.strictEqual(fit.overtimeShare, 0.5);
	});

	test("a tier or an overtime with no snaps is an error and not a share of zero", () => {
		assert.throws(
			() =>
				fitDesperation(
					everyTier([overtime("run")]).slice(1),
					TIERS,
					NO_MINIMUM,
				),
			/desperation tier 0/,
		);
		assert.throws(
			() => fitDesperation(everyTier(), TIERS, NO_MINIMUM),
			/overtime/,
		);
	});

	test("a tier with fewer snaps than the minimum is an error", () => {
		assert.throws(
			() => fitDesperation(everyTier([overtime("run")]), TIERS),
			/fewer/,
		);
	});
});
