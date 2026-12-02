import { assert, describe, test } from "vitest";
import { drawBlocks, PASS_BLOCK_RULES, RUN_BLOCK_RULES } from "./blocking.ts";
import type { BlockingHost } from "./blocking.ts";
import { makePlayer, makeTeams } from "./testing/fixtures.ts";

const ALWAYS = 0;

const host = (rng: () => number): BlockingHost => {
	const team = makeTeams();
	team[1].compositeRating = {
		...team[1].compositeRating,
		passRushing: 1,
		runStopping: 1,
	};
	const rb = makePlayer(1, "RB");
	return {
		field: { o: 0, d: 1, scrimmage: 25, down: 1, toGo: 10 },
		rng,
		team,
		playersOnField: [
			{
				OL: team[0].depth.OL.slice(0, 5),
				TE: team[0].depth.TE.slice(0, 1),
				RB: [rb],
			},
			{},
		],
	};
};

describe("drawBlocks", () => {
	test("every lineman blocks and helpers block when their draw allows", () => {
		const blocks = drawBlocks(
			host(() => ALWAYS),
			PASS_BLOCK_RULES,
		);
		const types = [...blocks.values()].map((b) => b.type);
		assert.strictEqual(types.filter((t) => t === "OL").length, 5);
		assert.strictEqual(types.filter((t) => t === "Other").length, 2);
	});

	test("the ball carrier never blocks and takes no draw", () => {
		let draws = 0;
		const sim = host(() => {
			draws += 1;
			return ALWAYS;
		});
		const carrier = sim.playersOnField[0].RB![0]!;
		const blocks = drawBlocks(sim, RUN_BLOCK_RULES, carrier);
		assert.isFalse(blocks.has(carrier));
		// Five linemen, then the tight end's chance and block
		assert.strictEqual(draws, 7);
	});
});
