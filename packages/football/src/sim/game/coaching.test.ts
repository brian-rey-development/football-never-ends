import { makeSeededRandom } from "@fne/kernel";
import { expect, test } from "vitest";
import type { CallAnswer, CallPoint, Coached } from "./coaching.ts";
import { GameSim } from "./GameSim.ts";
import type { PlayResolver, SnapInput } from "./resolver.ts";
import { makeTeams, TEST_SETTINGS } from "./testing/fixtures.ts";

const SEED = 20250906;

const build = (coached?: Coached, resolver?: PlayResolver) =>
	new GameSim({
		gid: 1,
		teams: makeTeams(),
		doPlayByPlay: true,
		homeCourtFactor: 1,
		neutralSite: false,
		allStarGame: false,
		baseInjuryRate: 0,
		settings: TEST_SETTINGS,
		rng: makeSeededRandom(SEED),
		coached,
		resolver,
	});

const playThrough = (
	sim: GameSim,
	answer: (point: CallPoint) => CallAnswer | undefined,
) => {
	const asked: CallPoint[] = [];
	const game = sim.play();
	let step = game.next();
	while (!step.done) {
		asked.push(step.value);
		step = game.next(answer(step.value));
	}
	return { asked, result: step.value };
};

const sevenYards: PlayResolver = ({ offense }) => ({
	kind: "run",
	carrier: offense.RB![0]!,
	yds: 7,
	lane: "middle",
	scramble: false,
	tacklers: [],
	outOfBounds: false,
	blocks: new Map(),
});

const spy = () => {
	const seen: SnapInput[] = [];
	const resolver: PlayResolver = (input) => {
		seen.push({ ...input, offense: {}, defense: {} });
		return sevenYards(input);
	};
	return { seen, resolver };
};

const BOTH = { t: 0, offense: true, defense: true } as const;

test("a coach who takes every suggestion plays the same game as no coach", () => {
	const { asked, result } = playThrough(build(BOTH), () => undefined);
	expect(asked.length).toBeGreaterThan(80);
	expect(result.playByPlay).toEqual(build().run().playByPlay);
});

test("the offense runs what its coach calls", () => {
	const { seen, resolver } = spy();
	const { asked } = playThrough(
		build({ t: 0, offense: true, defense: false }, resolver),
		(point) =>
			point.options.includes("run") ? { playType: "run" } : undefined,
	);
	expect(asked.every((p) => p.side === "offense" && p.o === 0)).toBe(true);
	const own = seen.filter((s) => s.o === 0);
	expect(own.length).toBeGreaterThan(20);
	expect(new Set(own.map((s) => s.playType))).toEqual(new Set(["run"]));
});

test("the defense is asked without seeing the play, and plays its call", () => {
	const { seen, resolver } = spy();
	const call = { shell: "twoHigh", blitz: true } as const;
	const { asked } = playThrough(
		build({ t: 0, offense: false, defense: true }, resolver),
		() => ({ defense: call }),
	);
	expect(asked.length).toBeGreaterThan(20);
	for (const point of asked) {
		expect(point.side).toBe("defense");
		expect(point.o).toBe(1);
		expect(point.suggested).toBeUndefined();
		expect(point.options).toEqual([]);
	}
	for (const snap of seen.filter((s) => s.o === 1)) {
		expect(snap.defensiveCall).toMatchObject(call);
	}
});

test("a call that is not on the sheet falls back to the suggestion", () => {
	const answered = playThrough(build(BOTH), (point) =>
		point.try ? { playType: "punt" } : undefined,
	);
	expect(answered.result.playByPlay).toEqual(build().run().playByPlay);
});

test("what a coach asks of a snap goes with his own snap and never to another", () => {
	const { seen, resolver } = spy();
	playThrough(
		build({ t: 0, offense: true, defense: false }, resolver),
		(point) =>
			point.options.includes("run")
				? { playType: "run", snap: { play: "iz" } }
				: undefined,
	);
	const theirs = seen.filter((s) => s.o !== 0);
	const own = seen.filter((s) => s.o === 0);
	expect(theirs.length).toBeGreaterThan(20);
	expect(new Set(theirs.map((s) => s.called))).toEqual(new Set([undefined]));
	expect(own.filter((s) => s.called?.play === "iz").length).toBeGreaterThan(20);
});
