import { assert, describe, test } from "vitest";
import type { QuoteFrame } from "./frames.ts";
import { inRotation, MIN_REPEAT_QUOTES } from "./rotation.ts";

const frame = (id: string): QuoteFrame => ({
	id,
	occasions: ["signing"],
	intent: "praisePlayer",
	candid: true,
	register: "plain",
	part: "lead",
	text: "{playerName} can play.",
});

const POOL = ["a", "b", "c", "d", "e"].map(frame);

const ids = (frames: readonly QuoteFrame[]) => frames.map((f) => f.id);

describe("inRotation", () => {
	test("unused frames are always in", () => {
		assert.deepEqual(ids(inRotation(POOL, () => undefined, 0)), ids(POOL));
	});

	test("a frame waits 100 league quotes", () => {
		const last = new Map([["a", 0]]);
		const at = (quotes: number) =>
			ids(inRotation(POOL, (id) => last.get(id), quotes));
		assert.notInclude(at(MIN_REPEAT_QUOTES - 1), "a");
	});

	test("then waits for half its pool to be said", () => {
		const order = new Map([
			["a", 0],
			["b", 1],
		]);
		const quotes = MIN_REPEAT_QUOTES * 2;
		assert.notInclude(
			ids(inRotation(POOL, (id) => order.get(id), quotes)),
			"a",
		);
		order.set("c", 2);
		assert.include(ids(inRotation(POOL, (id) => order.get(id), quotes)), "a");
	});

	test("the frame said longest ago always comes back once the window passes", () => {
		const order = new Map(POOL.map((f, i) => [f.id, i]));
		const back = inRotation(POOL, (id) => order.get(id), MIN_REPEAT_QUOTES * 2);
		assert.include(ids(back), "a");
	});
});
