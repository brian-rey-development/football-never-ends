import { assert, describe, test } from "vitest";
import { avgAgeAcquired, pickFlow, tradesPerSeason } from "./acquisitions.ts";
import type {
	EvidenceAsset,
	EvidenceInput,
	EvidenceSigning,
	EvidenceTrade,
} from "../../../../../common/executiveEvidenceTypes.ts";

const emptyInput = (): EvidenceInput => ({
	season: 2026,
	salaryCap: 200000,
	tenureSeasons: 0,
	draftedCount: 0,
	trades: [],
	signings: [],
	draftPicks: [],
	reSigns: [],
	roster: [],
});

const signing = (season: number, age: number): EvidenceSigning => ({
	season,
	age,
	pos: "WR",
	amount: 1000,
	years: 2,
});

const player = (pid: number, age: number): EvidenceAsset => ({
	kind: "player",
	pid,
	age,
	pos: "WR",
});

const pick = (round: number): EvidenceAsset => ({
	kind: "pick",
	season: 2027,
	round,
});

const trade = (
	received: EvidenceAsset[],
	sent: EvidenceAsset[],
): EvidenceTrade => ({ season: 2026, received, sent });

describe("avgAgeAcquired", () => {
	test("avgAgeAcquired from the spec example", () => {
		const input: EvidenceInput = {
			...emptyInput(),
			trades: [
				trade([player(1, 28), player(2, 27), pick(1)], [player(9, 33)]),
				trade([player(3, 26)], []),
			],
			signings: [signing(2026, 28), signing(2026, 31), signing(2027, 25)],
		};
		const metric = avgAgeAcquired(input);
		assert.strictEqual(metric.key, "avgAgeAcquired");
		assert.strictEqual(metric.value, 27.5);
		assert.strictEqual(metric.base, 6);
	});

	test("ignores players sent away and picks", () => {
		const input: EvidenceInput = {
			...emptyInput(),
			trades: [trade([pick(2)], [player(9, 40)])],
		};
		const metric = avgAgeAcquired(input);
		assert.strictEqual(metric.value, null);
		assert.strictEqual(metric.base, 0);
	});

	test("no decisions gives null, never NaN", () => {
		const input = emptyInput();
		const age = avgAgeAcquired(input);
		assert.strictEqual(age.value, null);
		assert.strictEqual(age.base, 0);

		const perSeason = tradesPerSeason(input);
		assert.strictEqual(perSeason.value, 0);
		assert.strictEqual(perSeason.base, 0);

		for (const metric of pickFlow(input)) {
			assert.strictEqual(metric.value, 0);
			assert.strictEqual(metric.base, 0);
		}
	});
});

describe("pickFlow", () => {
	test("pick flow counts firsts each way", () => {
		const input: EvidenceInput = {
			...emptyInput(),
			trades: [
				trade([], [pick(1)]),
				trade([player(1, 25)], [pick(1)]),
				trade([pick(3)], []),
			],
		};
		const flow = pickFlow(input);
		assert.deepStrictEqual(
			flow.map((m) => m.key),
			["firstsSent", "firstsReceived", "picksNet"],
		);
		assert.deepStrictEqual(
			flow.map((m) => m.value),
			[2, 0, -1],
		);
		assert.deepStrictEqual(
			flow.map((m) => m.base),
			[3, 3, 3],
		);
	});

	test("picksNet counts every round, firstsReceived only round 1", () => {
		const input: EvidenceInput = {
			...emptyInput(),
			trades: [trade([pick(1), pick(2), pick(7)], [pick(4)])],
		};
		const [, firstsReceived, picksNet] = pickFlow(input);
		assert.strictEqual(firstsReceived?.value, 1);
		assert.strictEqual(picksNet?.value, 2);
	});
});

describe("tradesPerSeason", () => {
	test("divides by tenure seasons, with a floor of one", () => {
		const trades = [trade([], []), trade([], []), trade([], [])];
		const long = tradesPerSeason({ ...emptyInput(), tenureSeasons: 3, trades });
		assert.strictEqual(long.value, 1);
		assert.strictEqual(long.base, 3);

		const short = tradesPerSeason({
			...emptyInput(),
			tenureSeasons: 0,
			trades,
		});
		assert.strictEqual(short.value, 3);
	});
});
