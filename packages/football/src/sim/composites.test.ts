import { describe, expect, test } from "vitest";
import { playerComposites } from "./composites.ts";
import type { CompositeRating } from "./types.ts";

// A Record over the union fails to compile when a key is missing or extra, so comparing its keys ties the union to the table
const EVERY_COMPOSITE: Record<CompositeRating, true> = {
	passingAccuracy: true,
	passingDeep: true,
	passingVision: true,
	athleticism: true,
	rushing: true,
	catching: true,
	gettingOpen: true,
	speed: true,
	passBlocking: true,
	runBlocking: true,
	passRushing: true,
	runStopping: true,
	passCoverage: true,
	tackling: true,
	avoidingSacks: true,
	ballSecurity: true,
	endurance: true,
	kickingPower: true,
	kickingAccuracy: true,
	puntingPower: true,
	puntingAccuracy: true,
};

describe("playerComposites", () => {
	test("COMPOSITE_WEIGHTS has exactly the CompositeRating keys", () => {
		expect(Object.keys(playerComposites(() => 1)).sort()).toEqual(
			Object.keys(EVERY_COMPOSITE).sort(),
		);
	});
});
