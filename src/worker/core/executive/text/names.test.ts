import { afterEach, assert, describe, expect, test, vi } from "vitest";
import type { PlayerBioInfoProcessed } from "../../../../common/types/player.ts";
import { executiveRng } from "../kernel/rng.ts";
import {
	drawExecutiveName,
	executiveNameKey,
	hasUsableNamePool,
	isRealExecutiveName,
} from "./names.ts";

const SEED = 99;
const DRAWS = 500;
const NO_TAKEN: ReadonlySet<string> = new Set();

const makeBio = (
	country: string,
	first: [string, number][],
	last: [string, number][],
): PlayerBioInfoProcessed => ({
	countries: { [country]: { first, last } },
	default: { colleges: [], fractionSkipCollege: 0, races: [] },
	frequencies: [[country, 1]],
});

const usaBio = makeBio(
	"USA",
	[
		["Les", 1],
		["Pat", 2],
	],
	[
		["Snead", 1],
		["Moore", 2],
	],
);

afterEach(() => vi.restoreAllMocks());

describe("drawExecutiveName", () => {
	test("never returns a real executive", () => {
		const spy = vi.spyOn(Math, "random");
		for (let eid = 0; eid < DRAWS; eid++) {
			const rng = executiveRng(SEED, eid, "identity");
			const { firstName, lastName } = drawExecutiveName(rng, usaBio, NO_TAKEN);
			assert.isFalse(isRealExecutiveName(firstName, lastName));
		}
		expect(spy).not.toHaveBeenCalled();
	});

	test("real women executives are filtered too", () => {
		assert.isTrue(isRealExecutiveName("Dawn", "Aponte"));
		assert.isTrue(isRealExecutiveName("Amy", "Trask"));
		assert.isTrue(isRealExecutiveName("Catherine", "Raîche"));
	});

	test("hasUsableNamePool reports whether a bio can name anyone", () => {
		assert.isTrue(hasUsableNamePool(usaBio));
		const empty: PlayerBioInfoProcessed = {
			...usaBio,
			countries: {},
			frequencies: [],
		};
		assert.isFalse(hasUsableNamePool(empty));
	});

	test("matching ignores case and diacritics", () => {
		assert.isTrue(isRealExecutiveName("hÓwie", "ROSEMAN"));
	});

	test("falls back when USA is missing", () => {
		const bio = makeBio("Canada", [["Alex", 1]], [["Tremblay", 1]]);
		const rng = executiveRng(SEED, 1, "identity");
		expect(() => drawExecutiveName(rng, bio, NO_TAKEN)).not.toThrow();
		const name = drawExecutiveName(rng, bio, NO_TAKEN);
		assert.deepEqual(name, { firstName: "Alex", lastName: "Tremblay" });
	});

	test("exhausted pool repeats deterministically", () => {
		const bio = makeBio("USA", [["Sam", 1]], [["Cole", 1]]);
		const taken = new Set([executiveNameKey("Sam", "Cole")]);
		const draw = () =>
			drawExecutiveName(executiveRng(SEED, 2, "identity"), bio, taken);
		expect(draw).not.toThrow();
		assert.deepEqual(draw(), draw());
		assert.deepEqual(draw(), { firstName: "Sam", lastName: "Cole" });
	});

	test("skips names already taken when others exist", () => {
		const taken = new Set([executiveNameKey("Pat", "Moore")]);
		for (let eid = 0; eid < DRAWS; eid++) {
			const rng = executiveRng(SEED, eid, "identity");
			const { firstName, lastName } = drawExecutiveName(rng, usaBio, taken);
			assert.notStrictEqual(`${firstName} ${lastName}`, "Pat Moore");
		}
	});

	test("rejects real names when the pool is dominated by them", () => {
		const bio = makeBio(
			"USA",
			[
				["Les", 1],
				["Pat", 2],
			],
			[["Snead", 1]],
		);
		for (let eid = 0; eid < DRAWS; eid++) {
			const rng = executiveRng(SEED, eid, "identity");
			const { firstName, lastName } = drawExecutiveName(rng, bio, NO_TAKEN);
			assert.isFalse(isRealExecutiveName(firstName, lastName));
		}
	});

	test("throws when every combination in the pool is real", () => {
		const bio = makeBio("USA", [["Les", 1]], [["Snead", 1]]);
		const rng = executiveRng(SEED, 3, "identity");
		expect(() => drawExecutiveName(rng, bio, NO_TAKEN)).toThrow(
			"No usable executive name in the name pool",
		);
	});

	test("throws on an empty pool", () => {
		const bio = makeBio("USA", [], []);
		const rng = executiveRng(SEED, 4, "identity");
		expect(() => drawExecutiveName(rng, bio, NO_TAKEN)).toThrow(
			"No usable executive name in the name pool",
		);
	});

	test("scans the pool when every random draw is real", () => {
		const bio = makeBio(
			"USA",
			[
				["Les", 1_000_000],
				["Pat", 1_000_001],
			],
			[["Snead", 1]],
		);
		const rng = executiveRng(SEED, 5, "identity");
		const name = drawExecutiveName(rng, bio, NO_TAKEN);
		assert.deepEqual(name, { firstName: "Pat", lastName: "Snead" });
	});

	test("picks the country with the largest cumulative step", () => {
		const bio: PlayerBioInfoProcessed = {
			countries: {
				Canada: { first: [["Alex", 1]], last: [["Tremblay", 1]] },
				Mexico: { first: [["Luis", 1]], last: [["Garcia", 1]] },
			},
			default: { colleges: [], fractionSkipCollege: 0, races: [] },
			frequencies: [
				["Canada", 10],
				["Mexico", 11],
			],
		};
		const rng = executiveRng(SEED, 6, "identity");
		const name = drawExecutiveName(rng, bio, NO_TAKEN);
		assert.deepEqual(name, { firstName: "Alex", lastName: "Tremblay" });
	});

	test("throws when no listed country has names", () => {
		const bio = makeBio("USA", [["Pat", 1]], [["Moore", 1]]);
		const rng = executiveRng(SEED, 7, "identity");
		const noUsa = {
			...bio,
			countries: {},
			frequencies: [["Canada", 1]] as [string, number][],
		};
		expect(() => drawExecutiveName(rng, noUsa, NO_TAKEN)).toThrow(
			"No usable executive name in the name pool",
		);
	});
});

describe("executiveNameKey", () => {
	test("normalizes case, diacritics and whitespace", () => {
		assert.strictEqual(
			executiveNameKey("PAT", " MOORE"),
			executiveNameKey("Pat", "Moore"),
		);
		assert.strictEqual(
			executiveNameKey("PAT  ", "MOORE"),
			executiveNameKey("Pat", "Moore"),
		);
		assert.strictEqual(
			executiveNameKey("Pat  Jr", "Moore"),
			executiveNameKey("Pat Jr", "Moore"),
		);
		assert.strictEqual(executiveNameKey("Pät", "Moore"), "pat moore");
	});

	test("a taken key blocks the name", () => {
		const taken = new Set([executiveNameKey("PAT  ", "moore")]);
		const bio = makeBio(
			"USA",
			[["Pat", 1]],
			[
				["Moore", 1],
				["Cole", 2],
			],
		);
		for (let eid = 0; eid < DRAWS; eid++) {
			const rng = executiveRng(SEED, eid, "identity");
			assert.strictEqual(drawExecutiveName(rng, bio, taken).lastName, "Cole");
		}
	});
});
