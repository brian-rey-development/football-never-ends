import { boxMullerWith, hash32, makeSeededRandom } from "@fne/kernel";
import { assert, describe, test, vi } from "vitest";
import {
	eventRng,
	executiveRng,
	readingRng,
	sampleCumSum,
	type RngPurpose,
} from "./rng.ts";

const SEED = 12345;
const EID = 7;
const PURPOSES: RngPurpose[] = [
	"identity",
	"traits",
	"voice",
	"quotes",
	"archetype",
];

describe("executiveRng", () => {
	test("same seed, eid and purpose give the same sequence", () => {
		const a = executiveRng(SEED, EID, "traits");
		const b = executiveRng(SEED, EID, "traits");
		for (let i = 0; i < 5; i++) {
			assert.strictEqual(a(), b());
		}
	});

	test("purposes are independent streams", () => {
		const traits = executiveRng(SEED, EID, "traits");
		const voice = executiveRng(SEED, EID, "voice");
		assert.notStrictEqual(traits(), voice());
	});

	test("hashes a domain salt so streams differ from unsalted ones", () => {
		const unsalted = makeSeededRandom(hash32([SEED, EID, 1]));
		const salted = executiveRng(SEED, EID, "identity");
		assert.notStrictEqual(salted(), unsalted());
	});

	test("never consumes Math.random", () => {
		const spy = vi.spyOn(Math, "random");
		for (const purpose of PURPOSES) {
			const rng = executiveRng(SEED, EID, purpose);
			for (let i = 0; i < 1000; i++) {
				rng();
			}
		}
		const rng = executiveRng(SEED, EID, "traits");
		for (let i = 0; i < 1000; i++) {
			boxMullerWith(rng, 0.5, 0.15);
		}
		assert.strictEqual(spy.mock.calls.length, 0);
		spy.mockRestore();
	});
});

describe("sampleCumSum", () => {
	test("respects cumulative weights", () => {
		const draws = 10000;
		const rng = executiveRng(SEED, EID, "identity");
		const rows: [string, number][] = [
			["a", 1],
			["b", 4],
		];
		let a = 0;
		for (let i = 0; i < draws; i++) {
			if (sampleCumSum(rng, rows) === "a") {
				a++;
			}
		}
		assert.isAbove(a / draws, 0.22);
		assert.isBelow(a / draws, 0.28);
	});
});

describe("eventRng and readingRng", () => {
	test("an event keys the quotes stream on the hash of its parts", () => {
		const parts = [4, 2, 9];
		assert.strictEqual(
			eventRng(SEED, parts)(),
			executiveRng(SEED, hash32(parts), "quotes")(),
		);
		assert.notStrictEqual(
			eventRng(SEED, parts)(),
			eventRng(SEED, [4, 2, 10])(),
		);
	});

	test("a reading replays for one key and differs between keys", () => {
		assert.strictEqual(
			readingRng(SEED, EID, "passing")(),
			readingRng(SEED, EID, "passing")(),
		);
		assert.notStrictEqual(
			readingRng(SEED, EID, "passing")(),
			readingRng(SEED, EID, "running")(),
		);
	});
});
