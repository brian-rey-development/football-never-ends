import { describe, expect, test } from "vitest";
import {
	capSavingsOnRelease,
	deadMoneyOnRelease,
	guaranteedThroughFor,
	guaranteesSomething,
	lockSeasonInProgress,
} from "./contractGuarantees.ts";

const MIN = 885;
const MAX = 60000;
const base = { start: 2026, minContract: MIN, maxContract: MAX };

describe("guaranteedThroughFor", () => {
	test("a star guarantees most of the deal, a minimum deal nothing", () => {
		const star = {
			...base,
			type: "freeAgent" as const,
			amounts: Array(5).fill(MAX),
		};
		const minimum = {
			...base,
			type: "freeAgent" as const,
			amounts: Array(2).fill(MIN),
		};
		expect(guaranteedThroughFor(star)).toBe(2028);
		expect(guaranteedThroughFor(minimum)).toBe(2025);
	});

	test("rookies by round", () => {
		const rookie = (draftRound: number) =>
			guaranteedThroughFor({
				...base,
				type: "rookie",
				amounts: Array(4).fill(5000),
				draftRound,
			});
		expect(rookie(1)).toBe(2029);
		expect(rookie(2)).toBe(2027);
		expect(rookie(5)).toBe(2025);
	});
});

describe("release", () => {
	const contract = {
		start: 2026,
		amounts: [10000, 12000, 14000],
		guaranteedThrough: 2026,
	};

	test("guaranteed seasons stay as dead money and the rest comes off the cap", () => {
		expect(deadMoneyOnRelease(contract, 2026)).toBe(10000);
		expect(capSavingsOnRelease(contract, 2026)).toBe(0);
		expect(deadMoneyOnRelease(contract, 2027)).toBe(0);
		expect(capSavingsOnRelease(contract, 2027)).toBe(12000);
	});

	test("a season is owed whatever was guaranteed once a payment was made for it", () => {
		const unguaranteed = {
			...contract,
			guaranteedThrough: 2025,
			payments: [],
		};
		const paid = {
			...unguaranteed,
			payments: [{ season: 2026, tid: 0, amount: 600 }],
		};
		const unpaid = lockSeasonInProgress(unguaranteed, 2026);
		const playing = lockSeasonInProgress(paid, 2026);
		expect(unpaid).toBe(unguaranteed);
		expect(capSavingsOnRelease(unpaid, 2026)).toBe(10000);
		expect(deadMoneyOnRelease(playing, 2026)).toBe(10000);
		expect(capSavingsOnRelease(playing, 2026)).toBe(0);
	});

	test("a payment for another season does not lock this one", () => {
		const oldPayment = {
			...contract,
			guaranteedThrough: 2025,
			payments: [{ season: 2025, tid: 0, amount: 600 }],
		};
		expect(lockSeasonInProgress(oldPayment, 2026)).toBe(oldPayment);
	});

	test("only a live guarantee counts, so legacy contracts guarantee nothing here", () => {
		expect(guaranteesSomething({ ...contract, guaranteedThrough: 2025 })).toBe(
			false,
		);
		expect(guaranteesSomething(contract)).toBe(true);
		expect(guaranteesSomething({ start: 2026, amounts: [1] })).toBe(false);
	});

	test("a contract from before guarantees existed is owed in full", () => {
		const legacy = { start: 2026, amounts: [10000, 12000] };
		expect(deadMoneyOnRelease(legacy, 2026)).toBe(22000);
		expect(capSavingsOnRelease(legacy, 2026)).toBe(0);
	});
});
