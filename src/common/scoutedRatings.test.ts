import { assert, test } from "vitest";
import { scoutedRating, textField } from "./scoutedRatings.ts";

test("ability and potential need their bounds, other ratings widen by their uncertainty", () => {
	const ratings = {
		ovr: 70,
		ovrRange: [64, 77],
		pot: 80,
		spd: 60,
		ratingSds: { spd: 0 },
	};
	assert.deepEqual(scoutedRating(ratings, "ovr"), { est: 70, lo: 64, hi: 77 });
	assert.strictEqual(scoutedRating(ratings, "pot"), undefined);
	assert.strictEqual(scoutedRating(ratings, "spd")?.est, 60);
	assert.strictEqual(scoutedRating(ratings, "thv"), undefined);
	assert.strictEqual(textField({ keyStats: "9 G" }, "keyStats"), "9 G");
});
