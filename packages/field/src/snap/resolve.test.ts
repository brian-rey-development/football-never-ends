import { expect, test } from "vitest";
import { ALL_DCALLS, ALL_PLAYS } from "../playcall/book.ts";
import { testSetup } from "../testing/setup.ts";
import { resolveSnap, resolveWithin } from "./resolve.ts";
import type { SnapOutcome } from "./types.ts";

const TIMEOUT_MS = 60_000;
const run = ALL_PLAYS.find((p) => p.kind === "run")!.id;
const seeds = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

const anySnap = (seed: number) =>
	resolveSnap(
		testSetup({
			seed,
			play: ALL_PLAYS[seed % ALL_PLAYS.length]!.id,
			coverage: ALL_DCALLS[seed % ALL_DCALLS.length]!.id,
		}),
	);

test("the same setup and seed give the same snap", () => {
	const setup = testSetup({ seed: 7, play: "mesh" });
	expect(resolveSnap(setup)).toEqual(resolveSnap(setup));
});

test(
	"a thousand snaps all end inside the field",
	() => {
		for (const seed of seeds(1000)) {
			const { yards, frames } = anySnap(seed);
			expect(yards).toBeGreaterThanOrEqual(-25);
			expect(yards).toBeLessThanOrEqual(75);
			expect(frames.length).toBeLessThanOrEqual(1301);
		}
	},
	TIMEOUT_MS,
);

const involved: Record<SnapOutcome["kind"], (out: SnapOutcome) => boolean> = {
	run: (o) => o.carrier !== undefined && o.passer === undefined,
	scramble: (o) => o.carrier === 1 && o.yards >= 0,
	complete: (o) => o.passer === 1 && o.carrier === o.target && !!o.defender,
	incomplete: (o) => !!o.target && !!o.defender && o.carrier === undefined,
	throwaway: (o) => o.passer === 1 && o.target === undefined && o.yards === 0,
	interception: (o) =>
		!!o.target && !!o.defender && o.returnYards !== undefined,
	sack: (o) => o.passer === 1 && o.carrier === 1 && o.yards <= 0,
};

test(
	"every kind of outcome happens and names who was involved",
	() => {
		const outcomes = seeds(2000).map(anySnap);
		for (const kind of Object.keys(involved) as SnapOutcome["kind"][]) {
			const ofKind = outcomes.filter((o) => o.kind === kind);
			expect(ofKind.length, kind).toBeGreaterThan(0);
			expect(
				ofKind.filter((o) => !involved[kind](o)),
				kind,
			).toEqual([]);
		}
	},
	TIMEOUT_MS,
);

test("blocks are reported for the players who were blocking", () => {
	const { blocks } = resolveSnap(testSetup({ play: "mesh" }));
	const ids = blocks.map((b) => b.id);
	expect(ids).toEqual(expect.arrayContaining([7, 8, 9, 10, 11]));
	expect(ids).not.toContain(101);
});

test("from the opponent's one, a gain is a touchdown", () => {
	for (const seed of seeds(200)) {
		const setup = testSetup({ seed, play: run, yardLine: 99, toGo: 1 });
		const out = resolveSnap(setup);
		expect(out.yards >= 1).toBe(out.end === "touchdown");
	}
});

test("on the own one, a loss into the end zone is a safety", () => {
	for (const seed of seeds(200)) {
		const out = resolveSnap(testSetup({ seed, play: run, yardLine: 1 }));
		expect(out.yards <= -1).toBe(out.end === "safety");
	}
});

test("a play that outlives the limit is a tackle where the ball is", () => {
	const out = resolveWithin(testSetup(), 0.2);
	expect(out.end).toBe("tackled");
	expect(out.carrier).toBeDefined();
});
