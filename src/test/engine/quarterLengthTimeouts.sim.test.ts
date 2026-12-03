import { makeSeededRandom } from "@fne/kernel";
import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { parseTargets } from "../../../analysis/calibration-football/targets.ts";
import g from "../../worker/util/g.ts";
import { drawMatchup, genLeague, initGameSim } from "./calibrationLeague.ts";
import { readText } from "./calibrationNode.ts";
import { required } from "../../../analysis/calibration-football/stats.ts";
import { mean } from "../harness/stats.ts";

const SEED = 23;
const GAMES = 400;
const NFL_QUARTER_LENGTH = 15;
const OTHER_QUARTER_LENGTHS = [5, 30];
const QUARTER_LENGTHS = [NFL_QUARTER_LENGTH, ...OTHER_QUARTER_LENGTHS];
const Z_SCORE = 3;
// The gap below is 6 to 11% of a game's timeouts, which is 2.9 standard errors at 30 minute quarters and 5 at 5, so the 3 of the NFL check would sit on the edge of it at 30 and the test would flip with the seed
const GAP_Z_SCORE = 2;
// The three lengths take about 6 s, so this leaves several times the measured time
const TEST_TIMEOUT_MS = 60_000;
const TARGETS_URL = new URL(
	"../../../analysis/calibration-football/targets.json",
	import.meta.url,
);
const originalRandom = Math.random;

const standardError = (values: readonly number[]) => {
	const centre = mean(values);
	const variance =
		values.reduce((sum, v) => sum + (v - centre) ** 2, 0) / (values.length - 1);
	return Math.sqrt(variance / values.length);
};

const timeoutsPerGame = async (numTeams: number) => {
	const counts: number[] = [];
	for (let i = 0; i < GAMES; i += 1) {
		const { sim } = await initGameSim(drawMatchup(numTeams), false);
		let called = 0;
		const doTimeout = sim.rules.doTimeout;
		sim.rules.doTimeout = (...args) => {
			called += 1;
			doTimeout(...args);
		};
		sim.run();
		counts.push(called);
	}
	return counts;
};

describe("timeouts whatever the quarter length", () => {
	const counts = new Map<number, number[]>();

	beforeAll(async () => {
		Math.random = makeSeededRandom(SEED);
		const numTeams = await genLeague();
		for (const quarterLength of QUARTER_LENGTHS) {
			g.setWithoutSavingToDB("quarterLength", quarterLength);
			counts.set(quarterLength, await timeoutsPerGame(numTeams));
		}
	}, TEST_TIMEOUT_MS);
	afterAll(() => {
		Math.random = originalRandom;
		g.setWithoutSavingToDB("quarterLength", NFL_QUARTER_LENGTH);
		g.setWithoutSavingToDB("godMode", false);
	});

	const countsAt = (quarterLength: number) =>
		required(counts.get(quarterLength), `games at ${quarterLength} minutes`);

	test("a game's timeouts at the NFL's quarter length are the NFL's on the snaps the sim can call one after, within the standard errors of the sample and of the target", async () => {
		const target = parseTargets(JSON.parse(await readText(TARGETS_URL)))
			.metrics["timeouts_per_game"];
		const sample = countsAt(NFL_QUARTER_LENGTH);
		assert.closeTo(
			mean(sample),
			required(target?.value, "timeouts_per_game target"),
			Z_SCORE *
				Math.hypot(
					required(target?.se, "timeouts_per_game target se"),
					standardError(sample),
				),
		);
	});

	// KNOWN GAP, open: the timeout rates are per snap at 15 minute quarters and are rescaled by strategyScale for other lengths, and the rescaling gives a game 6 to 11% fewer timeouts at 5 and at 30 minutes (6.38 and 6.69 against 7.15 in the seeded run). This asserts what the rescaling should give, which is the game at the NFL length within the standard errors of the two samples, so it is expected to fail while the gap is open and fails the run the day it closes, when the expectation goes.
	test.fails.each(OTHER_QUARTER_LENGTHS)(
		"a game's timeouts at %i minute quarters are those at 15 minute quarters within the two samples' standard errors",
		(quarterLength) => {
			const other = countsAt(quarterLength);
			const base = countsAt(NFL_QUARTER_LENGTH);
			assert.closeTo(
				mean(other),
				mean(base),
				GAP_Z_SCORE * Math.hypot(standardError(other), standardError(base)),
			);
		},
	);
});
