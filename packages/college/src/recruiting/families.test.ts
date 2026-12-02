import { assert, test } from "vitest";
import { withSeededStream } from "../streams/seededStream.ts";
import { drawFamily, FAMILIES, FAMILY_KEYS, type Family } from "./families.ts";

const DRAWS = 20_000;
const SEED = 77;
const SHARE_TOLERANCE = 0.02;
const MIN_WEIGHT = 0.8;
const MAX_WEIGHT = 1.25;
const PRIOR: Record<Family, number> = {
	airRaid: 0.13,
	spread: 0.37,
	proStyle: 0.28,
	powerRun: 0.18,
	option: 0.04,
};

const drawMany = () =>
	withSeededStream(SEED, (rng) =>
		Array.from({ length: DRAWS }, () => drawFamily(rng, PRIOR)),
	);

test("pass lean falls from air raid to option", () => {
	const leans = FAMILY_KEYS.map((key) => FAMILIES[key].passLean);
	for (let i = 1; i < leans.length; i++) {
		assert.isBelow(leans[i]!, leans[i - 1]!);
	}
});

test("recruit weights stay between 0.8 and 1.25", () => {
	for (const key of FAMILY_KEYS) {
		for (const weight of Object.values(FAMILIES[key].recruitWeights)) {
			assert.isAtLeast(weight, MIN_WEIGHT, key);
			assert.isAtMost(weight, MAX_WEIGHT, key);
		}
	}
});

test("air raid favors passers and option favors runners", () => {
	assert.isAbove(FAMILIES.airRaid.recruitWeights.QB!, 1);
	assert.isAbove(FAMILIES.airRaid.recruitWeights.WR!, 1);
	assert.isBelow(FAMILIES.option.recruitWeights.QB!, 1);
	assert.isAbove(FAMILIES.option.recruitWeights.RB!, 1);
});

test("a family is drawn in proportion to its prior", () => {
	const draws = drawMany();
	for (const key of FAMILY_KEYS) {
		const share = draws.filter((family) => family === key).length / DRAWS;
		assert.closeTo(share, PRIOR[key], SHARE_TOLERANCE, key);
	}
});

test("a draw reads the random stream once", () => {
	let calls = 0;
	drawFamily(() => {
		calls += 1;
		return 0.5;
	}, PRIOR);
	assert.strictEqual(calls, 1);
});

test("a draw at the very end of the stream still gives a family", () => {
	assert.strictEqual(
		drawFamily(() => 1 - Number.EPSILON, PRIOR),
		"option",
	);
});
