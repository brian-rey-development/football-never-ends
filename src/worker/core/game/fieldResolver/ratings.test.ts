import { expect, test } from "vitest";
import type { Position } from "@fne/field";
import { toFieldPlayer } from "./ratings.ts";
import { RATING_NORMS, type NormPosition } from "./ratingNorms.ts";
import type { Fielded } from "./slots.ts";

// A starter at the mean of every composite, except the one raised by a deviation
const spot = (
	from: NormPosition,
	pos: Position,
	raised?: keyof (typeof RATING_NORMS)["QB"],
) => {
	const compositeRating = Object.fromEntries(
		Object.entries(RATING_NORMS[from]).map(([key, [mean, deviation]]) => [
			key,
			key === raised ? mean + deviation : mean,
		]),
	);
	return {
		player: { id: 1, name: "A", compositeRating },
		pos,
		from,
	} as unknown as Fielded;
};

test.each(["passingDeep", "passingVision"] as const)(
	"a passer's %s makes his throws better",
	(skill) => {
		const average = toFieldPlayer(spot("QB", "QB"), "pass");
		const skilled = toFieldPlayer(spot("QB", "QB", skill), "pass");
		expect(skilled.thr).toBeGreaterThan(average.thr);
	},
);

test("a passer who avoids sacks is harder to bring down in the pocket", () => {
	const average = toFieldPlayer(spot("QB", "QB"), "pass");
	const slippery = toFieldPlayer(spot("QB", "QB", "avoidingSacks"), "pass");
	expect(slippery.elu).toBeGreaterThan(average.elu);
});

test("a receiver who gets open separates faster on passes only", () => {
	const open = spot("WR", "WR", "gettingOpen");
	const average = spot("WR", "WR");
	expect(toFieldPlayer(open, "pass").spd).toBeGreaterThan(
		toFieldPlayer(average, "pass").spd,
	);
	expect(toFieldPlayer(open, "run").spd).toBe(
		toFieldPlayer(average, "run").spd,
	);
});
