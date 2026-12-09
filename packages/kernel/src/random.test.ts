import { describe, expect, test } from "vitest";
import {
	CollegeStream,
	collegeCoachEid,
	deriveSeed,
	EXECUTIVE_DOMAIN_SALT,
	boxMullerWith,
	makeSeededRandom,
	pickWeighted,
	pickWeightedBy,
	pickWeightedOrThrow,
	choiceWith,
	randIntWith,
	realGaussWith,
	truncGaussWith,
	PlayLocationSalt,
	RandomPurpose,
	ScoutingStream,
	shuffled,
	shuffleInPlace,
	StreamEid,
	streamFor,
	streamSeed,
	uniformWith,
} from "./random.ts";
import { hash32 } from "./hash.ts";

const drawsOf = (rng: () => number, count: number) =>
	Array.from({ length: count }, rng);

describe("makeSeededRandom", () => {
	test("is pinned, because seeded leagues depend on its output", () => {
		const rng = makeSeededRandom(1);
		expect(drawsOf(rng, 3)).toEqual([
			0.6270739405881613, 0.002735721180215478, 0.5274470399599522,
		]);
		expect(drawsOf(makeSeededRandom(123456789), 2)).toEqual([
			0.2577907438389957, 0.9707721115555614,
		]);
	});

	test("replays the same sequence for the same seed", () => {
		expect(drawsOf(makeSeededRandom(9), 50)).toEqual(
			drawsOf(makeSeededRandom(9), 50),
		);
	});

	test("differs between seeds and stays in [0, 1)", () => {
		expect(drawsOf(makeSeededRandom(1), 5)).not.toEqual(
			drawsOf(makeSeededRandom(2), 5),
		);
		for (const draw of drawsOf(makeSeededRandom(5), 1000)) {
			expect(draw).toBeGreaterThanOrEqual(0);
			expect(draw).toBeLessThan(1);
		}
	});

	test("keeps its state per stream", () => {
		const a = makeSeededRandom(3);
		const b = makeSeededRandom(3);
		a();
		a();
		expect(b()).toBe(drawsOf(makeSeededRandom(3), 1)[0]);
	});
});

describe("shuffled", () => {
	test("keeps every item once and leaves the input alone", () => {
		const items = [1, 2, 3, 4, 5, 6];
		const result = shuffled(items, makeSeededRandom(4));
		expect(result.toSorted()).toEqual(items);
		expect(items).toEqual([1, 2, 3, 4, 5, 6]);
	});

	test("replays for the same stream and spreads over many seeds", () => {
		const items = [1, 2, 3, 4];
		expect(shuffled(items, makeSeededRandom(8))).toEqual(
			shuffled(items, makeSeededRandom(8)),
		);
		const firsts = new Set(
			Array.from(
				{ length: 100 },
				(_, seed) => shuffled(items, makeSeededRandom(seed))[0],
			),
		);
		expect(firsts.size).toBe(4);
	});

	test("takes one draw per position after the first and none for 0 or 1 item", () => {
		let draws = 0;
		const rng = () => {
			draws += 1;
			return 0.5;
		};
		shuffled([], rng);
		shuffled([1], rng);
		expect(draws).toBe(0);
		shuffled([1, 2, 3, 4], rng);
		expect(draws).toBe(3);
	});

	test("walks from the end, so a draw of 0 swaps each position with the first", () => {
		expect(shuffled([1, 2, 3], () => 0)).toEqual([2, 3, 1]);
	});
});

describe("shuffleInPlace", () => {
	test("changes the list itself, keeping every item once", () => {
		const list = [1, 2, 3, 4, 5];
		shuffleInPlace(list, makeSeededRandom(2));
		expect(list.toSorted()).toEqual([1, 2, 3, 4, 5]);
		expect(list).not.toEqual([1, 2, 3, 4, 5]);
	});

	test("walks from the front, so a draw of 0 rotates the list", () => {
		const list = [1, 2, 3];
		shuffleInPlace(list, () => 0);
		expect(list).toEqual([3, 1, 2]);
	});

	test("leaves empty and single lists alone without drawing", () => {
		const rng = () => {
			throw new Error("no draw expected");
		};
		const empty: number[] = [];
		const single = [1];
		shuffleInPlace(empty, rng);
		shuffleInPlace(single, rng);
		expect(empty).toEqual([]);
		expect(single).toEqual([1]);
	});
});

describe("pickWeightedOrThrow", () => {
	test("picks like pickWeighted", () => {
		const rows = [
			["a", 1],
			["b", 3],
		] as const;
		expect(pickWeightedOrThrow(() => 0.1, rows)).toBe("a");
		expect(pickWeightedOrThrow(() => 0.9, rows)).toBe("b");
	});

	test("throws for no rows without drawing", () => {
		let draws = 0;
		const rng = () => {
			draws += 1;
			return 0.5;
		};
		expect(() => pickWeightedOrThrow(rng, [])).toThrow(/at least one row/);
		expect(draws).toBe(0);
	});
});

describe("pickWeighted", () => {
	const rows = [
		["a", 1],
		["b", 2],
		["c", 7],
	] as const;

	test("follows the weights along one draw", () => {
		expect(pickWeighted(() => 0, rows)).toBe("a");
		expect(pickWeighted(() => 0.09, rows)).toBe("a");
		expect(pickWeighted(() => 0.1, rows)).toBe("b");
		expect(pickWeighted(() => 0.29, rows)).toBe("b");
		expect(pickWeighted(() => 0.3, rows)).toBe("c");
		expect(pickWeighted(() => 0.999, rows)).toBe("c");
	});

	test("never picks a row of weight 0 unless it is the fallback", () => {
		const withZero = [
			["a", 0],
			["b", 1],
		] as const;
		for (let seed = 0; seed < 50; seed++) {
			expect(pickWeighted(makeSeededRandom(seed), withZero)).toBe("b");
		}
	});

	test("falls back to the last row when rounding leaves the draw past the end", () => {
		expect(pickWeighted(() => 1, rows)).toBe("c");
	});

	test("is undefined for no rows and uses one draw", () => {
		let draws = 0;
		const rng = () => {
			draws += 1;
			return 0.5;
		};
		expect(pickWeighted(rng, [])).toBeUndefined();
		pickWeighted(rng, rows);
		expect(draws).toBe(2);
	});

	test("reproduces the weights over many seeded draws", () => {
		const rng = makeSeededRandom(77);
		const counts = { a: 0, b: 0, c: 0 };
		for (let i = 0; i < 10_000; i++) {
			counts[pickWeighted(rng, rows)!] += 1;
		}
		expect(counts.a / 10_000).toBeCloseTo(0.1, 1);
		expect(counts.b / 10_000).toBeCloseTo(0.2, 1);
		expect(counts.c / 10_000).toBeCloseTo(0.7, 1);
	});
});

describe("pickWeightedBy", () => {
	test("weighs items by a function and agrees with pickWeighted", () => {
		const items = ["aa", "b", "cccc"];
		const rows = items.map((item) => [item, item.length] as const);
		for (let seed = 0; seed < 20; seed++) {
			expect(
				pickWeightedBy(makeSeededRandom(seed), items, (item) => item.length),
			).toBe(pickWeighted(makeSeededRandom(seed), rows));
		}
	});

	test("is undefined for no items", () => {
		expect(
			pickWeightedBy(
				() => 0.5,
				[],
				() => 1,
			),
		).toBeUndefined();
	});
});

describe("RandomPurpose", () => {
	test("keeps every number it has always had", () => {
		expect(RandomPurpose).toEqual({
			identity: 1,
			traits: 2,
			voice: 3,
			quotes: 4,
			archetype: 5,
			job: 6,
			reading: 7,
			meeting: 7,
			game: 8,
			postGame: 9,
			coachExtraTraits: 10,
			talentEvaluation: 11,
			field: 12,
		});
	});

	test("shares 7 between reading and meeting on purpose", () => {
		expect(RandomPurpose.reading).toBe(RandomPurpose.meeting);
		const others = Object.entries(RandomPurpose)
			.filter(([name]) => name !== "reading" && name !== "meeting")
			.map(([, code]) => code);
		expect(new Set(others).size).toBe(others.length);
		expect(others).not.toContain(RandomPurpose.reading);
	});
});

describe("StreamEid and collegeCoachEid", () => {
	test("keep the fixed person ids", () => {
		expect(StreamEid).toEqual({
			leagueMix: -1,
			ownerMix: -2,
			coachMix: -3,
			coachOrder: -1000,
			coachPick: -1001,
			collegeCoachBase: -1_000_000,
			collegeCoachStride: 10_000,
		});
	});

	test("give each program and start season its own id below the base", () => {
		expect(collegeCoachEid(0, 2026)).toBe(-1_002_026);
		expect(collegeCoachEid(3, 2026)).toBe(-1_000_000 - 30_000 - 2026);
		expect(collegeCoachEid(1, 2026)).not.toBe(collegeCoachEid(0, 2026));
	});
});

describe("streamSeed and streamFor", () => {
	test("hash the domain salt, seed, person, purpose and extra keys in that order", () => {
		expect(streamSeed(RandomPurpose.traits, 42, 7)).toBe(
			hash32([EXECUTIVE_DOMAIN_SALT, 42, 7, 2]),
		);
		expect(streamSeed(RandomPurpose.job, 42, 7, 2030)).toBe(
			hash32([EXECUTIVE_DOMAIN_SALT, 42, 7, 6, 2030]),
		);
		expect(EXECUTIVE_DOMAIN_SALT).toBe(0x45584543);
	});

	test("are pinned against the streams saved leagues were built with", () => {
		expect(drawsOf(streamFor(RandomPurpose.traits, 42, 7), 2)).toEqual([
			0.6394994598813355, 0.07734547811560333,
		]);
		expect(drawsOf(streamFor(RandomPurpose.job, 42, 7, 2030), 2)).toEqual([
			0.33008607220835984, 0.8166336850263178,
		]);
	});

	test("keep purposes, people and seeds apart", () => {
		const base = streamSeed(RandomPurpose.traits, 1, 1);
		expect(streamSeed(RandomPurpose.voice, 1, 1)).not.toBe(base);
		expect(streamSeed(RandomPurpose.traits, 2, 1)).not.toBe(base);
		expect(streamSeed(RandomPurpose.traits, 1, 2)).not.toBe(base);
		expect(streamSeed(RandomPurpose.traits, 1, 1, 0)).not.toBe(base);
	});

	test("replays the same stream for the same keys", () => {
		expect(drawsOf(streamFor(RandomPurpose.voice, 5, 5), 10)).toEqual(
			drawsOf(streamFor(RandomPurpose.voice, 5, 5), 10),
		);
	});

	test("let reading and meeting share a number but not a stream", () => {
		expect(streamSeed(RandomPurpose.reading, 1, 2, 3)).toBe(
			streamSeed(RandomPurpose.meeting, 1, 2, 3),
		);
		expect(streamSeed(RandomPurpose.reading, 1, 2, 3, 4, 5)).not.toBe(
			streamSeed(RandomPurpose.meeting, 1, 2, 3),
		);
	});
});

describe("deriveSeed", () => {
	test("keeps a number apart from the same digits as a name", () => {
		expect(deriveSeed(1, 5)).not.toBe(deriveSeed(1, "5"));
		expect(deriveSeed(1, "a", "b")).not.toBe(deriveSeed(1, "ab"));
	});

	test("depends on the seed, the order and every part", () => {
		expect(deriveSeed(1, "x")).not.toBe(deriveSeed(2, "x"));
		expect(deriveSeed(1, "x", "y")).not.toBe(deriveSeed(1, "y", "x"));
		expect(deriveSeed(1, "x")).not.toBe(deriveSeed(1, "x", 0));
	});

	test("never repeats over ten thousand seasons and steps", () => {
		const steps = Object.values(CollegeStream);
		const seasons = 834;
		const seeds = new Set<number>();
		for (let season = 2026; season < 2026 + seasons; season++) {
			for (const step of steps) {
				seeds.add(deriveSeed(7, season, step));
			}
		}
		expect(seeds.size).toBe(seasons * steps.length);
	});

	test("keeps the number a saved college league was seeded with", () => {
		expect(deriveSeed(42, 2030, CollegeStream.programs)).toBe(2015326489);
	});

	test("returns an unsigned 32 bit integer", () => {
		const seed = deriveSeed(123, "programs", 2030);
		expect(Number.isInteger(seed)).toBe(true);
		expect(seed).toBeGreaterThanOrEqual(0);
		expect(seed).toBeLessThan(2 ** 32);
	});
});

describe("CollegeStream, PlayLocationSalt and ScoutingStream", () => {
	test("name every stream in use with the string it has always had", () => {
		for (const [key, value] of Object.entries(CollegeStream)) {
			expect(value).toBe(key);
		}
		expect(Object.keys(CollegeStream).sort()).toEqual(
			[
				"advisory",
				"close",
				"declare",
				"depart",
				"depth",
				"develop",
				"injury",
				"mix",
				"outlook",
				"programs",
				"recruit",
				"regimes",
				"schedule",
				"transfer",
			].sort(),
		);
	});

	test("keep the numbers of the other registries", () => {
		expect(PlayLocationSalt).toEqual({ pass: 1, run: 2 });
		expect(ScoutingStream.flatSeedStep).toBe(100_003);
		expect(ScoutingStream.noiseStart).toBe(0x9e3779b1 ^ 0xdeadbeef);
	});
});

test("uniformWith maps one draw onto its range", () => {
	expect(uniformWith(() => 0.5, 2, 6)).toBe(4);
});

test("boxMullerWith spends two draws and has the requested mean and spread", () => {
	let spent = 0;
	const base = makeSeededRandom(7);
	const rng = () => {
		spent += 1;
		return base();
	};
	const draws = 20_000;
	const values = Array.from({ length: draws }, () =>
		boxMullerWith(rng, 0.5, 0.15),
	);
	expect(spent).toBe(2 * draws);
	const mean = values.reduce((sum, v) => sum + v, 0) / draws;
	const spread = Math.sqrt(
		values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / draws,
	);
	expect(mean).toBeCloseTo(0.5, 2);
	expect(spread).toBeCloseTo(0.15, 2);
});

describe("rng primitives", () => {
	const fixed = (...draws: number[]) => {
		let i = 0;
		return () => draws[i++]!;
	};

	test("randIntWith covers both ends with one draw", () => {
		expect(randIntWith(fixed(0), 3, 6)).toBe(3);
		expect(randIntWith(fixed(0.999), 3, 6)).toBe(6);
	});

	test("choiceWith picks by running weight and treats bad weights as tiny", () => {
		expect(choiceWith(fixed(0.5), ["a", "b"])).toBe("b");
		expect(choiceWith(fixed(0.5), ["a", "b", "c"], [1, 0, 1])).toBe("a");
		expect(choiceWith(fixed(0.6), ["a", "b", "c"], [1, -1, 1])).toBe("c");
		expect(
			choiceWith(fixed(0.1), ["a", "b"], (item) => (item === "a" ? 0 : 1)),
		).toBe("b");
	});

	test("realGaussWith redraws outside the unit circle", () => {
		const rng = fixed(1, 1, 0.75, 0.5);
		expect(realGaussWith(rng, 10, 2)).toBeCloseTo(
			10 + 0.5 * Math.sqrt((-2 * Math.log(0.25)) / 0.25) * 2,
		);
	});

	test("truncGaussWith redraws until the value is inside the bounds", () => {
		const rng = makeSeededRandom(3);
		for (let i = 0; i < 100; i++) {
			const x = truncGaussWith(rng, 0, 5, -1, 1);
			expect(x).toBeGreaterThanOrEqual(-1);
			expect(x).toBeLessThanOrEqual(1);
		}
	});
});
