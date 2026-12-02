import { makeSeededRandom } from "@fne/kernel";
import { assert, test } from "vitest";
import { withSeededStream } from "./seededStream.ts";

const SEED = 11;
const OTHER_SEED = 97;

const drawThree = (rng: () => number) => [rng(), rng(), rng()];

test("the same seed gives the same draws", () => {
	const first = withSeededStream(OTHER_SEED, drawThree);
	const second = withSeededStream(OTHER_SEED, drawThree);
	assert.deepStrictEqual(second, first);
});

test("different seeds give different draws", () => {
	const first = withSeededStream(SEED, drawThree);
	const second = withSeededStream(OTHER_SEED, drawThree);
	assert.notDeepEqual(second, first);
});

test("the stream is the seeded generator of the kernel", () => {
	assert.deepStrictEqual(
		withSeededStream(SEED, drawThree),
		drawThree(makeSeededRandom(SEED)),
	);
});

test("the global stream is neither read nor replaced", () => {
	const original = Math.random;
	let reads = 0;
	Math.random = () => {
		reads++;
		return original();
	};
	const installed = Math.random;
	try {
		withSeededStream(OTHER_SEED, drawThree);
		assert.strictEqual(Math.random, installed);
		assert.strictEqual(reads, 0);
	} finally {
		Math.random = original;
	}
});
