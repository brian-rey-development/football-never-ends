import { assert, describe, test } from "vitest";
import { SALARY_CAP_SCALE } from "../../../../common/constants.ts";
import type { OwnerObjective } from "../../../../common/executiveTypes.ts";
import { OBJECTIVE_WEIGHT } from "./objectives.ts";
import { NEUTRAL_OWNER_TRAITS } from "../kernel/ownerSpec.ts";
import {
	EXPECTATION_SLOPE,
	MOOD_RETAIN,
	capMoodDelta,
	carryMood,
	FOOTBALL_MOOD_CAP,
	MOOD_CAP,
	expectedWins,
	playoffsDelta,
	playoffsDeltaFor,
	seasonMoodDelta,
	winsDelta,
	winsDeltaAgainst,
	type SeasonMoodInput,
} from "./moodDeltas.ts";

const GAMES = 82;
const ROUNDS = 4;
const TOLERANCE = 1e-12;

// The values updateOwnerMood computed inline before the terms were shared with GM job security
describe("owner mood deltas", () => {
	test("wins move the mood by a quarter point from winless to unbeaten", () => {
		assert.strictEqual(winsDelta(GAMES / 2, GAMES), 0);
		assert.closeTo(winsDelta(GAMES, GAMES), 0.25, TOLERANCE);
		assert.closeTo(winsDelta(0, GAMES), -0.25, TOLERANCE);
		assert.closeTo(winsDelta(60, GAMES), (0.25 * 19) / 41, TOLERANCE);
	});

	test("missing the playoffs costs 0.2", () => {
		assert.strictEqual(playoffsDelta(-1, ROUNDS), -0.2);
	});

	test("a playoff run pays by the round and a title pays 0.2", () => {
		assert.strictEqual(playoffsDelta(0, ROUNDS), 0);
		assert.closeTo(playoffsDelta(2, ROUNDS), 0.08, TOLERANCE);
		assert.closeTo(playoffsDelta(3, ROUNDS), 0.12, TOLERANCE);
		assert.strictEqual(playoffsDelta(ROUNDS, ROUNDS), 0.2);
	});

	test("a mood is capped at 1 and has no floor", () => {
		assert.closeTo(capMoodDelta(0.9, 0.25), 0.1, TOLERANCE);
		assert.strictEqual(capMoodDelta(0.5, 0.25), 0.25);
		assert.strictEqual(capMoodDelta(-3, -0.25), -0.25);
		assert.closeTo(
			capMoodDelta(FOOTBALL_MOOD_CAP - 0.1, 0.25, FOOTBALL_MOOD_CAP),
			0.1,
			TOLERANCE,
		);
	});
});

const FOOTBALL_GAMES = 17;
const NORM = { ...NEUTRAL_OWNER_TRAITS };
const NOTHING = { wins: 0, playoffs: 0, money: 0 };
const input = (overrides: Partial<SeasonMoodInput> = {}): SeasonMoodInput => ({
	won: 8.5,
	numGames: FOOTBALL_GAMES,
	playoffRoundsWon: 0,
	numPlayoffRounds: ROUNDS,
	profit: 15,
	salaryCap: SALARY_CAP_SCALE,
	budget: true,
	objectives: [],
	owner: NORM,
	...overrides,
});

describe("judging against what the owner expected", () => {
	test("the par for wins sits just under the target toward .500, with a steeper slope than before", () => {
		assert.closeTo(expectedWins(11, FOOTBALL_GAMES), 10.75, TOLERANCE);
		assert.strictEqual(expectedWins(8.5, FOOTBALL_GAMES), 8.5);
		const step =
			winsDeltaAgainst(11, FOOTBALL_GAMES, 11) -
			winsDeltaAgainst(10, FOOTBALL_GAMES, 11);
		assert.closeTo(
			step,
			EXPECTATION_SLOPE *
				(winsDelta(11, FOOTBALL_GAMES) - winsDelta(10, FOOTBALL_GAMES)),
			TOLERANCE,
		);
	});

	test("a missed postseason costs the full amount when asked, a tenth when not, and nothing in a rebuild", () => {
		assert.strictEqual(playoffsDeltaFor(-1, ROUNDS, "asked"), -0.2);
		assert.closeTo(playoffsDeltaFor(-1, ROUNDS, "unasked"), -0.02, TOLERANCE);
		assert.strictEqual(playoffsDeltaFor(-1, ROUNDS, "rebuilding"), 0);
		assert.strictEqual(
			playoffsDeltaFor(2, ROUNDS, "unasked"),
			playoffsDelta(2, ROUNDS),
		);
		assert.strictEqual(playoffsDeltaFor(ROUNDS, ROUNDS, "rebuilding"), 0.2);
	});

	test("with no objectives the season is the old math", () => {
		const season = input({ won: 12, playoffRoundsWon: -1, profit: 40 });
		const mood = seasonMoodDelta(season);
		assert.strictEqual(mood.wins, winsDelta(12, FOOTBALL_GAMES));
		assert.strictEqual(mood.playoffs, -0.2);
		assert.closeTo(mood.money, 25 / 100, TOLERANCE);
	});

	test("without a budget the money component stays at zero", () => {
		assert.strictEqual(
			seasonMoodDelta(input({ profit: -50, budget: false })).money,
			0,
		);
	});

	test("the same record earns more against a lower bar than against a higher one", () => {
		const record = { won: 10 };
		const lowBar = seasonMoodDelta(
			input({
				...record,
				objectives: [{ kind: "wins", target: 7, met: true }],
			}),
		);
		const highBar = seasonMoodDelta(
			input({
				...record,
				objectives: [{ kind: "wins", target: 10, met: true }],
			}),
		);
		assert.isAbove(lowBar.wins, highBar.wins);
	});

	test("a missed postseason the owner did not ask about costs a tenth, one asked about costs all of it", () => {
		const wins = { kind: "wins", target: 8, met: true } as const;
		const unasked = seasonMoodDelta(
			input({ playoffRoundsWon: -1, objectives: [wins] }),
		);
		assert.closeTo(unasked.playoffs, -0.02, TOLERANCE);
		const asked = seasonMoodDelta(
			input({
				playoffRoundsWon: -1,
				objectives: [wins, { kind: "playoffRounds", target: 0, met: false }],
			}),
		);
		assert.closeTo(asked.playoffs, -0.2 - OBJECTIVE_WEIGHT, TOLERANCE);
	});

	test("an agreed rebuild takes the cost of missing the playoffs away", () => {
		const wins = { kind: "wins", target: 5, met: true } as const;
		const mood = seasonMoodDelta(
			input({ playoffRoundsWon: -1, objectives: [wins], plan: "rebuild" }),
		);
		assert.strictEqual(mood.playoffs, 0);
		const run = seasonMoodDelta(
			input({ playoffRoundsWon: 2, objectives: [wins], plan: "rebuild" }),
		);
		assert.closeTo(run.playoffs, 0.08, TOLERANCE);
	});

	test("the objectives add their weight to the component they are about", () => {
		const objectives: OwnerObjective[] = [
			{ kind: "wins", target: 8, met: true },
			{ kind: "profit", target: 16, met: false },
		];
		const bare = seasonMoodDelta(
			input({
				objectives: [
					{ kind: "wins", target: 8 },
					{ kind: "profit", target: 16 },
				],
			}),
		);
		const judged = seasonMoodDelta(input({ objectives }));
		assert.closeTo(judged.wins - bare.wins, OBJECTIVE_WEIGHT, TOLERANCE);
		assert.closeTo(judged.money - bare.money, -OBJECTIVE_WEIGHT, TOLERANCE);
	});
});

describe("carryMood", () => {
	test("each component keeps its retained share and then adds the delta", () => {
		const { mood } = carryMood(
			{ wins: -0.4, playoffs: 0.2, money: 0 },
			{ wins: -0.1, playoffs: 0.1, money: 0.05 },
			0.5,
		);
		assert.closeTo(mood.wins, -0.3, TOLERANCE);
		assert.closeTo(mood.playoffs, 0.2, TOLERANCE);
		assert.closeTo(mood.money, 0.05, TOLERANCE);
	});

	test("a retain of one is the old accumulation", () => {
		const start = { wins: 0.3, playoffs: -0.5, money: 0.9 };
		const delta = { wins: 0.2, playoffs: -0.1, money: 0.3 };
		const { mood, cappedDeltas } = carryMood(start, delta, 1, MOOD_CAP);
		assert.closeTo(mood.wins, 0.5, TOLERANCE);
		assert.closeTo(mood.playoffs, -0.6, TOLERANCE);
		assert.closeTo(mood.money, 1, TOLERANCE);
		assert.closeTo(cappedDeltas.money, 0.1, TOLERANCE);
	});

	test("the top stays at the football cap, and at 1 with the old cap", () => {
		const full = { wins: 1, playoffs: 1, money: 1 };
		const gain = { wins: 0.5, playoffs: 0.5, money: 0.5 };
		const football = carryMood(full, gain, MOOD_RETAIN, FOOTBALL_MOOD_CAP).mood;
		assert.closeTo(
			Math.max(football.wins, football.playoffs, football.money),
			FOOTBALL_MOOD_CAP,
			TOLERANCE,
		);
		const old = carryMood(full, gain).mood;
		assert.closeTo(
			Math.max(old.wins, old.playoffs, old.money),
			MOOD_CAP,
			TOLERANCE,
		);
	});

	test("a long good run banks no more than the cap, so a decline spends it quickly", () => {
		let mood = { ...NOTHING };
		for (let season = 0; season < 20; season++) {
			mood = carryMood(
				mood,
				{ wins: 0.4, playoffs: 0, money: 0 },
				MOOD_RETAIN,
				FOOTBALL_MOOD_CAP,
			).mood;
		}
		assert.closeTo(mood.wins, FOOTBALL_MOOD_CAP, 1e-9);
		const decline = { wins: -0.15, playoffs: 0, money: 0 };
		for (let season = 0; season < 3; season++) {
			mood = carryMood(mood, decline, MOOD_RETAIN, FOOTBALL_MOOD_CAP).mood;
		}
		assert.isBelow(mood.wins, 0);
	});

	test("a lasting bad run settles at a floor instead of sinking forever", () => {
		let mood = { ...NOTHING };
		for (let season = 0; season < 1000; season++) {
			mood = carryMood(mood, { wins: -0.1, playoffs: 0, money: 0 }).mood;
		}
		assert.closeTo(mood.wins, -0.1 / (1 - MOOD_RETAIN), 1e-4);
	});

	test("old seasons fade, so a recovery outweighs an old collapse", () => {
		let mood = carryMood(NOTHING, { wins: -0.9, playoffs: 0, money: 0 }).mood;
		for (let season = 0; season < 3; season++) {
			mood = carryMood(mood, { wins: 0.3, playoffs: 0, money: 0 }).mood;
		}
		assert.isAbove(mood.wins, 0);
	});
});
