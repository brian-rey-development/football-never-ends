import { assert, describe, test } from "vitest";
import {
	builtShare,
	capOutlook,
	capShares,
	computeEvidence,
	ownDrafteesKept,
} from "./roster.ts";
import { EVIDENCE_KEYS } from "../../../../../common/executiveEvidenceKeys.ts";
import type {
	EvidenceInput,
	EvidenceMetric,
	EvidencePlayer,
} from "../../../../../common/executiveEvidenceTypes.ts";

const SEASON = 2026;

const emptyInput = (): EvidenceInput => ({
	season: SEASON,
	salaryCap: 200,
	tenureSeasons: 0,
	draftedCount: 0,
	trades: [],
	signings: [],
	draftPicks: [],
	reSigns: [],
	roster: [],
});

const player = (
	pid: number,
	pos: string,
	amount: number,
	overrides: Partial<EvidencePlayer> = {},
): EvidencePlayer => ({
	pid,
	pos,
	age: 26,
	contract: { amount, exp: SEASON },
	arrival: "trade",
	draftedByGm: false,
	...overrides,
});

const find = (metrics: EvidenceMetric[], key: string): EvidenceMetric => {
	const metric = metrics.find((m) => m.key === key);
	if (!metric) {
		throw new Error(`missing metric ${key}`);
	}
	return metric;
};

describe("capShares", () => {
	test("cap share ignores inherited players", () => {
		const input: EvidenceInput = {
			...emptyInput(),
			roster: [
				player(1, "QB", 30, { arrival: "inherited" }),
				player(2, "QB", 20),
			],
		};
		const metric = find(capShares(input), "capShareQB");
		assert.closeTo(metric.value ?? Number.NaN, 0.1, 1e-9);
		assert.strictEqual(metric.base, 1);
	});

	test("spec Detroit numbers", () => {
		const cap = 255.4;
		const input: EvidenceInput = {
			...emptyInput(),
			salaryCap: cap,
			roster: [
				player(1, "QB", 0.195 * cap),
				player(2, "OL", 0.22 * cap),
				player(3, "DL", 0.19 * cap),
			],
		};
		const shares = capShares(input);
		const total = ["capShareQB", "capShareOL", "capShareDL"]
			.map((key) => find(shares, key).value ?? Number.NaN)
			.reduce((a, b) => a + b, 0);
		assert.closeTo(total, 0.605, 1e-9);
	});

	test("a group with no qualifying players is zero with base 0", () => {
		const metric = find(capShares(emptyInput()), "capShareLB");
		assert.strictEqual(metric.value, 0);
		assert.strictEqual(metric.base, 0);
	});

	test("an unmapped position is skipped", () => {
		const input: EvidenceInput = {
			...emptyInput(),
			roster: [player(1, "XX", 50)],
		};
		const total = capShares(input).reduce((a, m) => a + (m.value ?? 0), 0);
		assert.strictEqual(total, 0);
	});
});

describe("capOutlook", () => {
	test("cap room and commitments", () => {
		const input: EvidenceInput = {
			...emptyInput(),
			salaryCap: 100,
			roster: [
				player(1, "QB", 10, {
					contract: { amount: 10, exp: SEASON + 2 },
				}),
			],
		};
		const outlook = capOutlook(input);
		assert.strictEqual(find(outlook, "capRoom").value, 90);
		assert.closeTo(
			find(outlook, "commitNext3").value ?? Number.NaN,
			20 / 3,
			1e-9,
		);
	});

	test("an unmapped position still counts in cap room", () => {
		const input: EvidenceInput = {
			...emptyInput(),
			salaryCap: 100,
			roster: [player(1, "XX", 40)],
		};
		assert.strictEqual(find(capOutlook(input), "capRoom").value, 60);
	});
});

describe("ownDrafteesKept", () => {
	test("is null when nobody was drafted", () => {
		const metric = ownDrafteesKept(emptyInput());
		assert.strictEqual(metric.value, null);
		assert.strictEqual(metric.base, 0);
	});

	test("divides kept draftees by draftedCount", () => {
		const input: EvidenceInput = {
			...emptyInput(),
			draftedCount: 4,
			roster: [player(1, "QB", 1, { draftedByGm: true }), player(2, "OL", 1)],
		};
		const metric = ownDrafteesKept(input);
		assert.strictEqual(metric.value, 0.25);
		assert.strictEqual(metric.base, 4);
	});
});

describe("builtShare", () => {
	test("is null with base 0 on an empty roster", () => {
		const metric = builtShare(emptyInput());
		assert.strictEqual(metric.value, null);
		assert.strictEqual(metric.base, 0);
	});

	test("shares non-inherited players over roster size", () => {
		const input: EvidenceInput = {
			...emptyInput(),
			roster: [
				player(1, "QB", 1, { arrival: "inherited" }),
				player(2, "OL", 1),
				player(3, "DL", 1, { arrival: "draft" }),
				player(4, "LB", 1, { arrival: "freeAgent" }),
			],
		};
		const metric = builtShare(input);
		assert.strictEqual(metric.value, 0.75);
		assert.strictEqual(metric.base, 4);
	});
});

describe("computeEvidence", () => {
	test("computeEvidence has a stable key order", () => {
		const keys = computeEvidence(emptyInput()).map((m) => m.key);
		assert.deepStrictEqual(keys, [...EVIDENCE_KEYS]);
	});

	test("the six selection metrics come last, in the order the harness names them", () => {
		assert.deepStrictEqual(EVIDENCE_KEYS.slice(-6), [
			"draftAge",
			"acquiredShareQB",
			"acquiredShareOL",
			"acquiredShareDL",
			"avgSigningAmount",
			"contractYears",
		]);
		const keys = computeEvidence(emptyInput()).map((m) => m.key);
		assert.deepStrictEqual(keys.slice(-6), EVIDENCE_KEYS.slice(-6));
	});

	test("an empty roster yields no NaN anywhere", () => {
		const metrics = computeEvidence(emptyInput());
		for (const metric of metrics) {
			assert.isFalse(Number.isNaN(metric.value), metric.key);
			assert.isFalse(Number.isNaN(metric.base), metric.key);
		}
	});
});
