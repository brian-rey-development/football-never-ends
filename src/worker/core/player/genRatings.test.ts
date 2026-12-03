/**
 * This is not actually a test, it's a script to see what the quartiles of ovr ratings look like for different draftAge settings, for use when parametrizing the age adjustment in genRatings.
 *
 * Run this like (after unskipping the test):
 *
 * $ pnpm exec vitest --run src/worker/core/player/genRatings.test.ts | grep QUARTILES
 *
 * It's in vitest rather than node.js because vitest has all the imports and crap set up.
 */

import { describe, test } from "vitest";
import { PLAYER } from "../../../common/constants.ts";
import { resetG } from "../../../test/helpers.ts";
import g from "../../util/g.ts";
import { createRandomPlayers } from "../league/create/createRandomPlayers.ts";
import { range } from "../../../common/utils.ts";
import { last } from "@fne/kernel";

const printQuartiles = async (age?: number) => {
	if (age !== undefined) {
		resetG();
		g.setWithoutSavingToDB("draftAges", [age, age]);
	}

	const players = await createRandomPlayers({
		activeTids: range(30),
		teams: range(30).map((tid) => ({ tid })),
	});

	const ovrs = players
		.filter((p) => p.tid >= PLAYER.FREE_AGENT)
		.map((p) => last(p.ratings).ovr)
		.sort((a, b) => a - b);
	const quartiles = [0.25, 0.5, 0.75].map(
		(fraction) => ovrs[Math.round(fraction * ovrs.length)],
	);
	console.log(
		"QUARTILES at",
		age !== undefined ? `age ${String(age).padStart(2)} ` : "default",
		quartiles,
	);
};

describe.skip("worker/core/player/genRatings", () => {
	test("this is not actually a test, see comment at the top of the file", async () => {
		await printQuartiles();

		/*for (const age of range(0, 50, 5)) {
			await printQuartiles(age);
		}*/
	});
});
