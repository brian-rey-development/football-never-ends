import { makeSeededRandom } from "@fne/kernel";
import clone from "just-clone";
import { describe, expect, test } from "vitest";
import { helpers } from "./helpers.ts";

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const VALUES_PER_SEED = 200;
const MAX_DEPTH = 4;
const MAX_WIDTH = 5;

type Random = () => number;

class Ratings {
	ovr = 50;
}
Object.assign(Ratings.prototype, { inherited: [1, 2] });

const pick = <T>(random: Random, items: readonly T[]): T =>
	items[Math.floor(random() * items.length)]!;

const LEAVES: readonly (() => unknown)[] = [
	() => 0,
	() => -0,
	() => Number.NaN,
	() => Infinity,
	() => 42.5,
	() => "",
	() => "QB",
	() => true,
	() => null,
	() => undefined,
	() => 10n,
	() => Symbol.for("deepCopy"),
	() => () => 1,
	() => new Date(86_400_000),
	() => /a.b/gis,
	() => new Float32Array([1.5, 2]),
	() => new Ratings(),
	() => Object.create(null) as object,
];

const sparseArray = (random: Random, depth: number) => {
	const array: unknown[] = [];
	array[2] = randomValue(random, depth + 1);
	Object.assign(array, { season: 2025 });
	return array;
};

const children = (random: Random, depth: number) =>
	Array.from({ length: Math.floor(random() * MAX_WIDTH) }, () =>
		randomValue(random, depth + 1),
	);

const BRANCHES: readonly ((random: Random, depth: number) => unknown)[] = [
	children,
	sparseArray,
	(random, depth) =>
		Object.fromEntries(
			children(random, depth).map((child, i) => [`k${i}`, child]),
		),
	(random, depth) => new Set(children(random, depth)),
	(random, depth) =>
		new Map(children(random, depth).map((child, i) => [i, child])),
];

function randomValue(random: Random, depth = 0): unknown {
	if (depth >= MAX_DEPTH || random() < 0.4) {
		return pick(random, LEAVES)();
	}
	return pick(random, BRANCHES)(random, depth);
}

const tagOf = (value: unknown) => Object.prototype.toString.call(value);

const keysOf = (value: object) => {
	const keys: string[] = [];
	for (const key in value) {
		keys.push(key);
	}
	return keys;
};

// What a copy of a built-in object that is not a collection holds
const scalarOf = (value: unknown) => {
	if (value instanceof Date) {
		return value.getTime();
	}
	if (value instanceof RegExp) {
		return `${value.source}/${value.flags}`;
	}
	return ArrayBuffer.isView(value) ? Array.from(value as Float32Array) : null;
};

const entriesOf = (value: unknown): unknown[] =>
	value instanceof Set || value instanceof Map ? [...value] : [];

// Equal in every way a copy can differ: shape, own and inherited keys, values with Object.is, and whether the copy is the original object or a new one
const expectSameCopy = (
	actual: unknown,
	expected: unknown,
	source: unknown,
) => {
	expect(actual === source).toBe(expected === source);
	if (typeof expected !== "object" || expected === null) {
		expect(Object.is(actual, expected)).toBe(true);
		return;
	}
	const actualObject = actual as Record<string, unknown>;
	const expectedObject = expected as Record<string, unknown>;
	const sourceObject = source as Record<string, unknown>;
	expect(tagOf(actual)).toBe(tagOf(expected));
	expect(Object.getPrototypeOf(actual)).toBe(Object.getPrototypeOf(expected));
	expect(scalarOf(actual)).toEqual(scalarOf(expected));
	expect(keysOf(actualObject)).toEqual(keysOf(expectedObject));
	if (Array.isArray(expected)) {
		expect((actual as unknown[]).length).toBe(expected.length);
	}
	for (const key of keysOf(expectedObject)) {
		expectSameCopy(actualObject[key], expectedObject[key], sourceObject[key]);
	}
	const actualEntries = entriesOf(actual);
	const sourceEntries = entriesOf(source);
	for (const [i, entry] of entriesOf(expected).entries()) {
		expectSameCopy(actualEntries[i], entry, sourceEntries[i]);
	}
};

describe("helpers.deepCopy", () => {
	test.each(SEEDS)("copies exactly like just-clone, seed %i", (seed) => {
		const random = makeSeededRandom(seed);
		for (let i = 0; i < VALUES_PER_SEED; i += 1) {
			const value = randomValue(random);
			const expected =
				typeof value === "object" && value !== null ? clone(value) : value;
			expectSameCopy(helpers.deepCopy(value), expected, value);
		}
	});

	test("a copy shares no array or plain object with its source", () => {
		const source = { depth: { QB: [1, 2] }, list: [{ pid: 3 }] };
		const copy = helpers.deepCopy(source);
		copy.depth.QB.push(4);
		copy.list[0]!.pid = 5;
		expect(source).toEqual({ depth: { QB: [1, 2] }, list: [{ pid: 3 }] });
	});
});
