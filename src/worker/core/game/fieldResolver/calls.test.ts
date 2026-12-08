import { expect, test } from "vitest";
import type { SnapInput } from "@fne/football/sim";
import { makeSeededRandom } from "@fne/kernel";
import { callPlay } from "./calls.ts";

const some = (count: number) => Array.from({ length: count }, () => ({}));

const input = (playType: SnapInput["playType"]) =>
	({
		playType,
		offense: {
			QB: some(1),
			RB: some(1),
			WR: some(3),
			TE: some(1),
			OL: some(5),
		},
		field: { scrimmage: 25, down: 1, toGo: 10 },
	}) as unknown as SnapInput;

test("the play a coach names is the play that runs", () => {
	const named = { ...input("pass"), called: { play: "mesh" } };
	expect(callPlay(named, "powerRun", makeSeededRandom(1))).toBe("mesh");
});

test("a run named for a pass is refused rather than swapped for another", () => {
	const named = { ...input("pass"), called: { play: "iz" } };
	expect(() => callPlay(named, "proStyle", makeSeededRandom(1))).toThrow(
		"iz is not a pass play",
	);
});
