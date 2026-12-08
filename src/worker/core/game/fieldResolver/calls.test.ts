import { expect, test } from "vitest";
import { offenseBook } from "@fne/field";
import type { SnapInput } from "@fne/football/sim";
import { makeSeededRandom } from "@fne/kernel";
import type { PlayFamily } from "../../../../common/liveCall.ts";
import { callPlay } from "./calls.ts";

const DRAWS = 40;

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

const book = offenseBook({ scheme: { off: "pro", def: "singleHigh" } });

const called = (playType: SnapInput["playType"], family: PlayFamily) => {
	const rng = makeSeededRandom(1);
	return Array.from({ length: DRAWS }, () => {
		const id = callPlay(input(playType), "proStyle", rng, family);
		return book.find((play) => play.id === id)!;
	});
};

test.each(["quick", "mid", "deep"] as const)(
	"calls a %s pass when the coach asks for one",
	(depth) => {
		for (const play of called("pass", depth)) {
			expect(play).toMatchObject({ kind: "pass", depth });
		}
	},
);

test.each([
	["inside", ["inside"]],
	["outside", ["outside", "tackle"]],
] as const)("calls an %s run when the coach asks for one", (family, kinds) => {
	for (const play of called("run", family)) {
		expect(play.kind).toBe("run");
		expect(kinds).toContain((play as { run: { k: string } }).run.k);
	}
});

test("ignores a family that does not match the play the game is running", () => {
	for (const play of called("run", "deep")) {
		expect(play.kind).toBe("run");
	}
});
