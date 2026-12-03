import { assert, describe, test } from "vitest";
import { timeoutCell, timeoutIndex, TIMEOUT_CELLS } from "@fne/football/sim";
import {
	cellAt,
	fitTimeoutRates,
	heldOutLogLikelihood,
	pseudoHitsPrior,
	pseudoSnapsPrior,
	SIX_BUCKETS,
	TABLE_BUCKETS,
} from "./timeoutFit.ts";
import type { LogSnap } from "./types.ts";

const logSnap = (rest: Partial<LogSnap> = {}): LogSnap => ({
	game: "g",
	quarter: 4,
	minutesLeft: 1.5,
	scoreDiff: 7,
	offenseLeft: 2,
	defenseLeft: 3,
	kind: "run",
	clockClass: "running",
	scored: false,
	drive: "d",
	driveStart: { quarter: 4, minutesLeft: 3, cause: "punt" },
	offenseTimeout: false,
	defenseTimeout: false,
	...rest,
});

const SITUATION = {
	quarter: 4,
	numPeriods: 4,
	minutesLeft: 1.5,
	quarterMinutes: 15,
	scoreDiff: 7,
};

describe("fitTimeoutRates", () => {
	const snaps = Array.from({ length: 4000 }, (_, i) =>
		logSnap({ defenseTimeout: i % 4 === 0 }),
	);
	const rates = fitTimeoutRates(snaps);

	test("a cell with plenty of snaps keeps its own share", () => {
		const cell = timeoutCell(SITUATION, "defense", "running", 3);
		assert.closeTo(rates[timeoutIndex(cell)]!, 0.25, 0.01);
	});

	test("a cell with no snaps falls back on the pooled rate of its coarser cells", () => {
		const unseen = timeoutCell(
			{ ...SITUATION, minutesLeft: 6 },
			"defense",
			"running",
			3,
		);
		assert.closeTo(rates[timeoutIndex(unseen)]!, 0.25, 0.01);
	});

	test("a side with no timeout left is not exposure", () => {
		const none = fitTimeoutRates(
			snaps.map((s) => ({ ...s, defenseLeft: 0, defenseTimeout: false })),
		);
		const cell = timeoutCell(SITUATION, "defense", "running", 3);
		assert.strictEqual(none[timeoutIndex(cell)], 0);
		assert.strictEqual(none.length, TIMEOUT_CELLS);
	});

	test("scores, kicks, spikes and overtime are left out", () => {
		const out = fitTimeoutRates([
			logSnap({ scored: true, defenseTimeout: true }),
			logSnap({ kind: "punt", defenseTimeout: true }),
			logSnap({ kind: "spike", defenseTimeout: true }),
			logSnap({ quarter: 5, defenseTimeout: true }),
			logSnap(),
		]);
		assert.isTrue(out.every((rate) => rate === 0));
	});

	test("a snap that ends its period is left out, because the clock ran out and no timeout could follow", () => {
		const hit = logSnap({ defenseTimeout: true });
		const cell = timeoutCell(SITUATION, "defense", "running", 3);
		const endsQuarter = fitTimeoutRates([hit, logSnap({ quarter: 3 })]);
		const endsGame = fitTimeoutRates([hit, logSnap({ game: "h" })]);
		const continues = fitTimeoutRates([hit, logSnap()]);
		assert.isTrue(endsQuarter.every((rate) => rate === 0));
		assert.isTrue(endsGame.every((rate) => rate === 0));
		assert.isAbove(continues[timeoutIndex(cell)]!, 0);
	});

	test("a stopped clock is a cell of its own", () => {
		const both = fitTimeoutRates([
			...Array.from({ length: 4000 }, () => logSnap({ clockClass: "stopped" })),
			...snaps,
		]);
		const running = timeoutCell(SITUATION, "defense", "running", 3);
		const halted = timeoutCell(SITUATION, "defense", "stopped", 3);
		assert.closeTo(both[timeoutIndex(running)]!, 0.25, 0.01);
		assert.strictEqual(both[timeoutIndex(halted)], 0);
	});
});

describe("snaps whose clock class is unknown", () => {
	const unknown = (hit = true) =>
		logSnap({ clockClass: "unknown", defenseTimeout: hit, outOfBounds: true });
	const outOfBounds = (clockClass: "stopped" | "running") =>
		logSnap({ clockClass, outOfBounds: true });
	const closed = (snaps: LogSnap[]) => [...snaps, logSnap()];
	const rateAt = (rates: number[], clockClass: "stopped" | "running") =>
		rates[timeoutIndex(timeoutCell(SITUATION, "defense", clockClass, 3))]!;

	test("keep their timeouts in the rates, as running when no out of bounds play is known to stop the clock", () => {
		const rates = fitTimeoutRates(
			closed(Array.from({ length: 40 }, () => unknown())),
		);
		assert.isAbove(rateAt(rates, "running"), 0.9);
		assert.strictEqual(rateAt(rates, "stopped"), 0);
	});

	test("are split between the classes by the share of out of bounds plays that stop the clock", () => {
		const known = [
			...Array.from({ length: 100 }, () => outOfBounds("stopped")),
			...Array.from({ length: 300 }, () => outOfBounds("running")),
		];
		const withUnknown = fitTimeoutRates(
			closed([...known, ...Array.from({ length: 40 }, () => unknown())]),
		);
		const without = fitTimeoutRates(closed(known));
		assert.strictEqual(rateAt(without, "stopped"), 0);
		assert.closeTo(rateAt(withUnknown, "stopped"), 10 / 110, 0.01);
		assert.closeTo(rateAt(withUnknown, "running"), 30 / 330, 0.01);
	});

	test("are exposure for the side that did not call the timeout, who did not call one", () => {
		const hits = Array.from({ length: 20 }, () =>
			logSnap({ defenseTimeout: true }),
		);
		const offenseCalled = Array.from({ length: 20 }, () =>
			logSnap({
				clockClass: "unknown",
				offenseTimeout: true,
				outOfBounds: true,
			}),
		);
		const rates = fitTimeoutRates(closed([...hits, ...offenseCalled]));
		assert.closeTo(rateAt(rates, "running"), 0.5, 0.05);
	});

	test("are left out in overtime", () => {
		const rates = fitTimeoutRates(
			closed([logSnap({ ...unknown(), quarter: 5 })]),
		);
		assert.isTrue(rates.every((rate) => rate === 0));
	});
});

describe("a kneel", () => {
	const run = Array.from({ length: 4000 }, (_, i) =>
		logSnap({ defenseTimeout: i % 4 === 0 }),
	);
	const kneels = Array.from({ length: 4000 }, () => logSnap({ kind: "kneel" }));

	test("is a cell of its own, so its timeouts do not lift the rate of a run", () => {
		const rates = fitTimeoutRates([...run, ...kneels]);
		const running = timeoutCell(SITUATION, "defense", "running", 3);
		const kneel = timeoutCell(SITUATION, "defense", "kneel", 3);
		assert.closeTo(rates[timeoutIndex(running)]!, 0.25, 0.01);
		assert.strictEqual(rates[timeoutIndex(kneel)], 0);
	});

	test("held-out timeouts are scored better when kneels are told apart than when pooled", () => {
		const train = [...run, ...kneels];
		const test = [
			...Array.from({ length: 1000 }, (_, i) =>
				logSnap({ defenseTimeout: i % 4 === 1 }),
			),
			...Array.from({ length: 1000 }, () => logSnap({ kind: "kneel" })),
		];
		const prior = pseudoHitsPrior(2);
		const apart = heldOutLogLikelihood(train, test, prior, TABLE_BUCKETS);
		const pooled = heldOutLogLikelihood(
			train,
			test,
			prior,
			TABLE_BUCKETS,
			true,
		);
		assert.isAbove(apart, pooled);
	});
});

describe("a coarser bucket layout", () => {
	const SIXTH_MINUTE = 7;
	const FIFTH_MINUTE = 5.5;
	const hits = Array.from({ length: 2000 }, (_, i) =>
		logSnap({ minutesLeft: SIXTH_MINUTE, defenseTimeout: i % 2 === 0 }),
	);
	const thin = Array.from({ length: 10 }, () =>
		logSnap({ minutesLeft: FIFTH_MINUTE }),
	);
	const rateAtFifth = (layout: typeof TABLE_BUCKETS) =>
		fitTimeoutRates([...hits, ...thin], pseudoHitsPrior(4), layout)[
			timeoutIndex(
				timeoutCell(
					{ ...SITUATION, minutesLeft: FIFTH_MINUTE },
					"defense",
					"running",
					3,
				),
			)
		]!;

	test("is the table's buckets pooled, edges 8, 5, 3, 2 and 1 giving buckets 0, 1, 1, 2, 2, 3, 4, 5", () => {
		assert.deepEqual(SIX_BUCKETS, [0, 1, 1, 2, 2, 3, 4, 5]);
		assert.deepEqual(TABLE_BUCKETS, [0, 1, 2, 3, 4, 5, 6, 7]);
	});

	test("pools the counts of the buckets it merges, so hits in one move the rate of the other", () => {
		assert.isAbove(rateAtFifth(SIX_BUCKETS), 0.45);
		assert.isBelow(rateAtFifth(TABLE_BUCKETS), 0.3);
	});
});

describe("cellAt", () => {
	test("inverts timeoutIndex for every cell of the table", () => {
		for (let index = 0; index < TIMEOUT_CELLS; index += 1) {
			assert.strictEqual(timeoutIndex(cellAt(index)), index);
		}
	});
});

describe("the prior", () => {
	const rare = (hits: number) => [
		...Array.from({ length: 2000 }, () => logSnap()),
		...Array.from({ length: 20 }, (_, i) =>
			logSnap({ minutesLeft: 6, defenseTimeout: i < hits }),
		),
	];
	const cell = timeoutCell(
		{ ...SITUATION, minutesLeft: 6 },
		"defense",
		"running",
		3,
	);

	test("a thin cell with a few hits is pulled toward the coarser rate", () => {
		const pooled = fitTimeoutRates(rare(0));
		const thin = fitTimeoutRates(rare(5));
		assert.isAbove(thin[timeoutIndex(cell)]!, pooled[timeoutIndex(cell)]!);
		assert.isBelow(thin[timeoutIndex(cell)]!, 5 / 20);
	});

	test("held-out log-likelihood is the log probability of the hits and misses under the fitted rate", () => {
		const fixture = [
			...[true, false, false, false].map((hit) =>
				logSnap({ offenseLeft: 0, defenseTimeout: hit }),
			),
			logSnap({ kind: "punt" }),
		];
		const expected = Math.log(0.25) + 3 * Math.log(0.75);
		for (const prior of [pseudoHitsPrior(4), pseudoSnapsPrior(25)]) {
			assert.closeTo(
				heldOutLogLikelihood(fixture, fixture, prior),
				expected,
				1e-9,
			);
		}
	});
});
