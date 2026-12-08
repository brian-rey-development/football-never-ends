import { makeSeededRandom } from "@fne/kernel";
import { afterAll, expect, test } from "vitest";
import type { SnapOutcome } from "@fne/field";
import {
	genLeague,
	initGameSim,
} from "../../../../test/engine/calibrationLeague.ts";
import { createFieldResolver } from "./index.ts";

const GAMES = 12;
const TIMEOUT_MS = 120_000;
const ENDED_AS = {
	run: "run",
	scramble: "run",
	complete: "passComplete",
	sack: "sack",
	incomplete: "passIncomplete",
	throwaway: "passIncomplete",
	interception: "interception",
} as const;
const SNAP_EVENTS = new Set<string>(Object.values(ENDED_AS));

type Logged = {
	type: string;
	yds?: number;
	td?: boolean;
	safety?: boolean;
	touchback?: boolean;
};

const originalRandom = Math.random;

afterAll(() => {
	Math.random = originalRandom;
});

const playOne = async (seed: number) => {
	const outcomes: SnapOutcome[] = [];
	const resolver = createFieldResolver({
		seed,
		playbooks: ["proStyle", "airRaid"],
		onSnap: (outcome) => outcomes.push(outcome),
	});
	const { sim } = await initGameSim([0, 1], true, undefined, resolver);
	const log = sim.run().playByPlay as Logged[];
	return { outcomes, log };
};

const agrees = (outcome: SnapOutcome, event: Logged) => {
	expect(event.type).toBe(ENDED_AS[outcome.kind]);
	const gained = ["run", "scramble", "complete", "sack"];
	if (gained.includes(outcome.kind)) {
		expect(event.yds).toBe(outcome.yards);
		expect(event.safety).toBe(outcome.end === "safety");
	}
	if (outcome.kind !== "sack" && gained.includes(outcome.kind)) {
		expect(event.td).toBe(outcome.end === "touchdown");
	}
};

test(
	"every snap is booked as the field played it",
	async () => {
		Math.random = makeSeededRandom(7);
		await genLeague();
		let checked = 0;
		for (let seed = 1; seed <= GAMES; seed++) {
			const { outcomes, log } = await playOne(seed);
			const snaps = log.filter((e) => SNAP_EVENTS.has(e.type));
			expect(snaps.length).toBe(outcomes.length);
			outcomes.forEach((outcome, i) => agrees(outcome, snaps[i]!));
			const returns = log.filter((e) => e.type === "interceptionReturn");
			const picks = outcomes.filter((o) => o.kind === "interception");
			picks.forEach((pick, i) => {
				expect(returns[i]!.td).toBe(pick.end === "touchdown");
				expect(returns[i]!.touchback).toBe(pick.end === "touchback");
			});
			checked += outcomes.length;
		}
		expect(checked).toBeGreaterThan(1000);
	},
	TIMEOUT_MS,
);
