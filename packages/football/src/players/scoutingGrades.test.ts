import { assert, test } from "vitest";
import {
	ROLE_TIERS,
	roleOrder,
	roleSpan,
	starterReference,
	tierLevel,
} from "./scoutingGrades.ts";

test("a depth chart's bar is the league's average starter, over every starting slot", () => {
	assert.equal(starterReference([70, 60, 50, 40], 1), 70);
	assert.equal(starterReference([70, 60, 50, 40], 3), 60);
	assert.equal(starterReference([undefined, 64], 2), 64);
	assert.isUndefined(starterReference([], 1));
});

const STARTER = 60;
const exact = (ovr: number) => ({ est: ovr, lo: ovr, hi: ovr });

test("each tier begins at its gap to the average starter", () => {
	const at = (gap: number) => roleSpan(exact(STARTER + gap), STARTER)?.likely;
	assert.strictEqual(at(11), "elite");
	assert.strictEqual(at(10), "highEnd");
	assert.strictEqual(at(4), "highEnd");
	assert.strictEqual(at(-3), "solid");
	assert.strictEqual(at(-4), "marginal");
	assert.strictEqual(at(-7), "marginal");
	assert.strictEqual(at(-12), "qualityReserve");
	assert.strictEqual(at(-19), "reserve");
	assert.strictEqual(at(-20), "fringe");
});

test("a role names the likely tier and the tiers at both ends of the scouts' range", () => {
	assert.deepEqual(roleSpan({ est: 58, lo: 50, hi: 66 }, STARTER), {
		likely: "solid",
		best: "highEnd",
		worst: "qualityReserve",
	});
	assert.isUndefined(roleSpan({ est: 50, lo: 20, hi: 80 }, STARTER));
});

test("tiers rank by the likely tier, then by the best end of the range", () => {
	assert.strictEqual(tierLevel("elite"), ROLE_TIERS.length);
	assert.strictEqual(tierLevel("fringe"), 1);
	const sure = roleOrder({ likely: "solid", best: "solid", worst: "solid" });
	const upside = roleOrder({
		likely: "solid",
		best: "elite",
		worst: "reserve",
	});
	const better = roleOrder({
		likely: "highEnd",
		best: "highEnd",
		worst: "highEnd",
	});
	assert.isAbove(upside, sure);
	assert.isAbove(better, upside);
});
