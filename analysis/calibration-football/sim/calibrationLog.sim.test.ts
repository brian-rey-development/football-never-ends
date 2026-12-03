import { makeSeededRandom } from "@fne/kernel";
import { afterAll, assert, beforeAll, describe, test } from "vitest";
import type { LogSnap } from "../types.ts";
import { type TimeoutClockClass, timeoutRate } from "@fne/football/sim";
import { extractLog } from "./calibrationLog.ts";
import { splitSnaps } from "./calibrationPlays.ts";
import { isCallable } from "../timeoutExposure.ts";
import {
	genTwoTeams,
	initGameSim,
} from "../../../src/test/engine/gameSimTestUtils.ts";

const SEED = 5;
const STOPPED_CLOCK_SEED = 6;
const KNEEL_SEED = 7;
const GAMES = 6;
const MAX_TIMEOUTS = 3;
// 300 games hold about 550 expected timeouts on a stopped clock, enough that a sim that never calls one is 20 standard errors under and not within them, and take about 1.5 s
const STOPPED_CLOCK_GAMES = 300;
const LOG_TIMEOUT_MS = 60_000;
// A kneel is a late and rare snap, so 1500 games hold only about 60 expected timeouts after one, where a sim that gives a kneel the rate of a run calls more than 300
const KNEEL_GAMES = 1500;
const NFL_PERIODS = 4;
const NFL_QUARTER_MINUTES = 15;
const Z_SCORE = 4;
const originalRandom = Math.random;

beforeAll(async () => {
	Math.random = makeSeededRandom(SEED);
	await genTwoTeams();
});

afterAll(() => {
	Math.random = originalRandom;
});

const timeoutsOf = async (
	seed: number,
	games: number,
	counts: (s: LogSnap) => boolean,
	clockClass: TimeoutClockClass,
) => {
	Math.random = makeSeededRandom(seed);
	let expected = 0;
	let observed = 0;
	for (let i = 0; i < games; i += 1) {
		const { log } = await playGame(500 + i);
		for (const [index, s] of log.entries()) {
			if (!counts(s) || !isCallable(s, log[index + 1])) {
				continue;
			}
			const situation = {
				quarter: s.quarter,
				numPeriods: NFL_PERIODS,
				minutesLeft: s.minutesLeft,
				quarterMinutes: NFL_QUARTER_MINUTES,
				scoreDiff: s.scoreDiff,
			};
			const rate = (role: "offense" | "defense", left: number) =>
				left > 0 ? timeoutRate(situation, role, clockClass, left) : 0;
			expected +=
				rate("offense", s.offenseLeft) + rate("defense", s.defenseLeft);
			observed += (s.offenseTimeout ? 1 : 0) + (s.defenseTimeout ? 1 : 0);
		}
	}
	return { expected, observed };
};

const playGame = async (index: number) => {
	const stops: boolean[] = [];
	const game = await initGameSim(true, ({ clockStopped }) => {
		stops.push(clockStopped);
	});
	const events = game.run().playByPlay ?? [];
	return { events, stops, log: extractLog(events, `g${index}`, stops) };
};

describe("extractLog", () => {
	test("every timeout event is credited to one snap and side, and the timeouts left stay in range", async () => {
		for (let i = 0; i < GAMES; i += 1) {
			const { events, log } = await playGame(i);
			const called = events.filter((e) => e.type === "timeout").length;
			assert.isAbove(called, 0);
			const credited = log.reduce(
				(total, s) =>
					total + (s.offenseTimeout ? 1 : 0) + (s.defenseTimeout ? 1 : 0),
				0,
			);
			assert.strictEqual(credited, called, `game ${i}`);
			for (const s of log) {
				assert.isAtLeast(Math.min(s.offenseLeft, s.defenseLeft), 0);
				assert.isAtMost(Math.max(s.offenseLeft, s.defenseLeft), MAX_TIMEOUTS);
			}
		}
	});

	test("a game has scrimmage snaps, kneels late and drives that start with a cause", async () => {
		const { log } = await playGame(100);
		assert.isAbove(log.filter((s) => s.kind === "pass").length, 10);
		assert.isAbove(log.filter((s) => s.kind === "run").length, 10);
		assert.isAbove(log.filter((s) => s.kind === "punt").length, 0);
		assert.strictEqual(log[0]!.driveStart.cause, "kickoff");
		assert.isTrue(log.every((s) => s.drive.startsWith("g100|")));
	});

	test("the sim records whether the clock was stopped once for every snap", async () => {
		const { events, stops, log } = await playGame(200);
		assert.strictEqual(stops.length, splitSnaps(events).length);
		const stopped = log.filter((s) => s.clockClass === "stopped").length;
		assert.isAbove(stopped, 0);
		assert.isBelow(stopped, log.length);
	});

	test("an incomplete pass and an interception stop the clock", async () => {
		const { events, stops } = await playGame(300);
		for (const [index, snap] of splitSnaps(events).entries()) {
			const types = snap.events.map((e) => e.type);
			if (types.includes("passIncomplete") || types.includes("interception")) {
				assert.isTrue(stops[index], `snap ${index}`);
			}
		}
	});

	test("a timeout event names the side that called it as it was at the snap and says it stopped the clock only when the clock was running", async () => {
		for (let i = 0; i < GAMES; i += 1) {
			const { events, stops } = await playGame(400 + i);
			for (const [index, snap] of splitSnaps(events).entries()) {
				for (const event of snap.events) {
					if (event.type !== "timeout") {
						continue;
					}
					assert.strictEqual(event.offense, event.t === snap.clock.t);
					assert.strictEqual(event.toStopClock, !stops[index]);
				}
			}
		}
	});

	test(
		"the timeouts on a stopped clock are as many as the stopped cells' fitted rates give, within the standard error, so a sim that never calls one fails as a sim that always does",
		{ timeout: LOG_TIMEOUT_MS },
		async () => {
			const { expected, observed } = await timeoutsOf(
				STOPPED_CLOCK_SEED,
				STOPPED_CLOCK_GAMES,
				(s) => s.clockClass === "stopped",
				"stopped",
			);
			assert.isAbove(expected, 0);
			assert.closeTo(observed, expected, Z_SCORE * Math.sqrt(expected));
		},
	);

	test(
		"the timeouts after a kneel are as many as the kneel cells' fitted rates give, which a sim that gave a kneel the rate of a run would overshoot fivefold",
		{ timeout: LOG_TIMEOUT_MS },
		async () => {
			const { expected, observed } = await timeoutsOf(
				KNEEL_SEED,
				KNEEL_GAMES,
				(s) => s.kind === "kneel",
				"kneel",
			);
			assert.isAbove(expected, 0);
			assert.closeTo(observed, expected, Z_SCORE * Math.sqrt(expected));
		},
	);
});
