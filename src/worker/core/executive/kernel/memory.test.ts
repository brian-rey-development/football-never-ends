import { assert, describe, test } from "vitest";
import type { ExecutiveMemory } from "../../../../common/executiveTypes.ts";
import {
	currentIntensity,
	MAX_MEMORIES,
	MIN_RELATIONSHIP_WEIGHT,
	recordMemory,
	relationship,
	removeTradeMemory,
	type MemoryClock,
} from "./memory.ts";

const NOW: MemoryClock = { season: 2030, week: 5 };

const memory = (overrides: Partial<ExecutiveMemory> = {}): ExecutiveMemory => ({
	kind: "rejectedOffer",
	season: NOW.season,
	week: NOW.week,
	intensity: 0.5,
	valence: -0.5,
	pids: [],
	dpids: [],
	...overrides,
});

const deepFreeze = <T>(value: T): T => {
	if (typeof value === "object" && value !== null) {
		for (const inner of Object.values(value)) {
			deepFreeze(inner);
		}
		Object.freeze(value);
	}
	return value;
};

describe("currentIntensity", () => {
	test("intensity halves after exactly one season", () => {
		const m = memory({ intensity: 0.8 });
		const later = { season: NOW.season + 1, week: NOW.week };
		assert.closeTo(currentIntensity(m, later), 0.4, 1e-9);
	});

	test("intensity at the same week is unchanged", () => {
		assert.strictEqual(currentIntensity(memory({ intensity: 0.8 }), NOW), 0.8);
	});

	test("a memory from the future does not grow", () => {
		const m = memory({ intensity: 0.8, season: NOW.season + 1 });
		assert.strictEqual(currentIntensity(m, NOW), 0.8);
	});
});

describe("recordMemory", () => {
	test("a trade memory is appended and never merged", () => {
		const trade = memory({ kind: "trade", valence: 0.4, eventEid: 1 });
		const once = recordMemory([], trade, NOW);
		const twice = recordMemory(once, { ...trade, eventEid: 2 }, NOW);
		assert.strictEqual(twice.length, 2);
		assert.deepEqual(
			twice.map((m) => m.eventEid),
			[1, 2],
		);
	});

	test("two rejected offers reinforce, and repeated ones saturate below 1", () => {
		const weak = memory({ intensity: 0.05 });
		const two = recordMemory(recordMemory([], weak, NOW), weak, NOW);
		assert.strictEqual(two.length, 1);
		assert.closeTo(two[0]!.intensity, 0.0975, 1e-9);
		let all: ExecutiveMemory[] = [];
		for (let i = 0; i < 50; i++) {
			all = recordMemory(all, weak, NOW);
		}
		assert.strictEqual(all.length, 1);
		assert.isBelow(all[0]!.intensity, 1);
		assert.isAbove(all[0]!.intensity, 0.9);
	});

	test("reinforcing decays the old intensity first and moves the clock", () => {
		const old = memory({ intensity: 0.8, season: NOW.season - 1 });
		const [merged] = recordMemory([old], memory({ intensity: 0.5 }), NOW);
		assert.closeTo(merged!.intensity, 0.4 + 0.5 * 0.6, 1e-9);
		assert.strictEqual(merged!.season, NOW.season);
		assert.strictEqual(merged!.week, NOW.week);
	});

	test("opposite valence signs do not merge", () => {
		const bad = memory({ kind: "outperformedAfterTrade", valence: -0.3 });
		const good = memory({ kind: "outperformedAfterTrade", valence: 0.3 });
		assert.strictEqual(recordMemory([bad], good, NOW).length, 2);
	});

	test("valence is averaged by weight and pids are unioned up to 10", () => {
		const a = memory({ intensity: 0.3, valence: -0.2, pids: [1, 2] });
		const pids = Array.from({ length: 12 }, (_, i) => i + 10);
		const b = memory({ intensity: 0.3, valence: -0.6, pids });
		const [merged] = recordMemory([a], b, NOW);
		assert.closeTo(merged!.valence, -0.4, 1e-9);
		assert.strictEqual(merged!.pids.length, 10);
		assert.deepEqual(merged!.pids.slice(0, 2), [1, 2]);
	});

	test("an incoming aftermath clears quoted and replaces the phrase", () => {
		const old = memory({
			kind: "injuredAfterTrade",
			aftermath: "the knee injury",
			quoted: true,
		});
		const incoming = memory({
			kind: "injuredAfterTrade",
			aftermath: "the torn ACL",
		});
		const [merged] = recordMemory([old], incoming, NOW);
		assert.strictEqual(merged!.aftermath, "the torn ACL");
		assert.isUndefined(merged!.quoted);
	});

	test("old memories are pruned and the strongest 30 are kept", () => {
		const faded = memory({ intensity: 0.5, season: NOW.season - 10 });
		const trades = Array.from({ length: 40 }, (_, i) =>
			memory({ kind: "trade", eventEid: i, intensity: 0.1 + i * 0.02 }),
		);
		const out = recordMemory(
			[faded, ...trades],
			memory({ kind: "trade", eventEid: 99, intensity: 0.9 }),
			NOW,
		);
		assert.strictEqual(out.length, MAX_MEMORIES);
		assert.isFalse(out.includes(faded));
		assert.isTrue(out.some((m) => m.eventEid === 99));
		assert.isFalse(out.some((m) => m.eventEid === 0));
	});

	test("inputs are not mutated", () => {
		const input = deepFreeze([memory({ pids: [3] })]);
		const incoming = deepFreeze(memory({ pids: [4] }));
		recordMemory(input, incoming, NOW);
		removeTradeMemory(input, 1);
		relationship(input, NOW);
		assert.deepEqual(input[0]!.pids, [3]);
	});
});

describe("removeTradeMemory", () => {
	test("removes only the matching trade", () => {
		const list = [
			memory({ kind: "trade", eventEid: 1 }),
			memory({ kind: "trade", eventEid: 2 }),
			memory({ kind: "rejectedOffer", eventEid: 1 }),
		];
		const out = removeTradeMemory(list, 1);
		assert.strictEqual(out.length, 2);
		assert.deepEqual(
			out.map((m) => m.kind),
			["trade", "rejectedOffer"],
		);
	});
});

describe("relationship", () => {
	test("relationship is the intensity-weighted mean", () => {
		const list = [
			memory({ intensity: 0.6, valence: 1 }),
			memory({ kind: "trade", intensity: 0.2, valence: -1 }),
		];
		assert.closeTo(relationship(list, NOW)!, (0.6 - 0.2) / 0.8, 1e-9);
	});

	test("relationship is undefined with no memories and when all weight is faded", () => {
		assert.isUndefined(relationship([], NOW));
		const faint = memory({ intensity: MIN_RELATIONSHIP_WEIGHT / 2 });
		assert.isUndefined(relationship([faint], NOW));
		const faded = memory({ intensity: 1, season: NOW.season - 10 });
		assert.isUndefined(relationship([faded], NOW));
	});
});
