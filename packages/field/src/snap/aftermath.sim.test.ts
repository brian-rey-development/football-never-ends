import { expect, test } from "vitest";
import { ALL_PLAYS } from "../playcall/book.ts";
import { testSetup } from "../testing/setup.ts";
import type { ReplayFrame } from "../types.ts";
import { resolveSnap } from "./resolve.ts";

const SECONDS_AFTER = 2.2;
const WALKING = 1;
const runPlay = ALL_PLAYS.find((p) => p.kind === "run")!.id;
const seeds = Array.from({ length: 60 }, (_, i) => i + 1);

const players = (frame: ReplayFrame) =>
	frame.a.map((anim, i) => ({
		anim,
		speed: Math.hypot(frame.f[i * 7 + 3]!, frame.f[i * 7 + 4]!),
		down: frame.f[i * 7 + 6] === 1,
		clock: frame.f[i * 7 + 5]!,
	}));

test("everyone finishes what they were doing after the whistle", () => {
	for (const seed of seeds) {
		const { aftermath } = resolveSnap(
			testSetup({ seed, play: ALL_PLAYS[seed % ALL_PLAYS.length]!.id }),
		);
		expect(aftermath.length).toBeCloseTo(SECONDS_AFTER * 60, -1);
		for (const player of players(aftermath.at(-1)!)) {
			expect(["dive", "block"]).not.toContain(player.anim);
			expect(player.down).toBe(false);
			expect(player.speed).toBeLessThan(WALKING);
		}
	}
});

test("a scorer celebrates", () => {
	const outcome = seeds
		.map((seed) =>
			resolveSnap(testSetup({ seed, play: runPlay, yardLine: 99 })),
		)
		.find((o) => o.end === "touchdown")!;
	expect(players(outcome.aftermath.at(-1)!).map((p) => p.anim)).toContain(
		"celebrate",
	);
});

test("a carrier told to go down starts falling then, not part way through", () => {
	const outcome = seeds
		.map((seed) => resolveSnap(testSetup({ seed, play: runPlay, goDownAt: 1 })))
		.find((o) => o.end === "tackled" && o.tacklers.length === 0)!;
	const fallen = players(outcome.frames.at(-1)!).find((p) => p.down)!;
	expect(fallen.clock).toBe(0);
});
