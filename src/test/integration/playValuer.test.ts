import { makeSeededRandom } from "@fne/kernel";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
	deriveMatch,
	type MatchEvent,
	type MatchState,
} from "../../ui/util/matchCenter/index.ts";
import type { GameSim } from "@fne/football/sim";
import { genTwoTeams, initGameSim } from "../engine/gameSimTestUtils.ts";

const SEED = 11;
const TOLERANCE = 1e-9;
const TEST_TIMEOUT_MS = 60 * 1000;

const originalRandom = Math.random;

let sim: GameSim;
let match: MatchState;

describe("PlayValuer", () => {
	beforeAll(async () => {
		Math.random = makeSeededRandom(SEED);
		await genTwoTeams();
		sim = await initGameSim(true);
		const result = sim.run();
		match = deriveMatch(
			(result.playByPlay ?? []) as MatchEvent[],
			sim.valuer.info,
		);
	}, TEST_TIMEOUT_MS);

	afterAll(() => {
		Math.random = originalRandom;
	});

	test("one entry per snap, like the match center", () => {
		expect(sim.valuer.log.length).toBe(match.plays.length);
		expect(match.plays.length).toBeGreaterThan(100);
	});

	test("matches the match center EPA play by play", () => {
		const compared = match.plays.filter((play, i) => {
			if (play.epa === undefined) {
				return false;
			}
			expect(Math.abs(sim.valuer.log[i]!.epa! - play.epa)).toBeLessThan(
				TOLERANCE,
			);
			return true;
		});
		expect(compared.length).toBeGreaterThan(100);
	});

	test("closes the last play at game end", () => {
		expect(sim.valuer.log.at(-1)?.epa).toBeDefined();
	});

	test("wp has one point per snap plus the final", () => {
		expect(sim.valuer.wp.length).toBe(match.winSeries.length);
		for (const [i, point] of match.winSeries.entries()) {
			expect(Math.abs(sim.valuer.wp[i]! - point.wp)).toBeLessThan(TOLERANCE);
		}
	});
});

const SUMMARY_GAMES = 20;
const SUMMARY_BYTES = 4096;
const SUMMARY_SEED = 17;
const SUMMARY_TIMEOUT_MS = 120 * 1000;

describe("match summary", () => {
	test(
		"summary drives match the match center drives, and the summary fits the size budget",
		{ timeout: SUMMARY_TIMEOUT_MS },
		async () => {
			Math.random = makeSeededRandom(SUMMARY_SEED);
			await genTwoTeams();
			let largest = 0;
			for (let i = 0; i < SUMMARY_GAMES; i += 1) {
				const game = await initGameSim(true);
				const result = game.run();
				const derived = deriveMatch(
					(result.playByPlay ?? []) as MatchEvent[],
					game.valuer.info,
				);
				const summary = result.matchSummary;
				expect(
					summary.drives.map(([t, start, plays, yards, seconds, out]) => ({
						t,
						start,
						plays,
						yards,
						seconds,
						result: out,
					})),
				).toEqual(
					derived.drives.map((d) => ({
						t: d.t,
						start: d.start,
						plays: d.plays,
						yards: d.yards,
						seconds: d.seconds,
						result: d.result,
					})),
				);
				expect(summary.wp).toEqual(
					derived.winSeries.map((point) => Math.round(point.wp * 1000)),
				);
				largest = Math.max(largest, JSON.stringify(summary).length);
			}
			Math.random = originalRandom;
			expect(largest).toBeLessThan(SUMMARY_BYTES);
		},
	);
});
