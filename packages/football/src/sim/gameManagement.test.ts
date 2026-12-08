import { makeSeededRandom, mean } from "@fne/kernel";
import { afterEach, assert, beforeAll, describe, test, vi } from "vitest";
import { EARLY_TIMEOUT_SPREAD } from "../generated/clockFit.ts";
import {
	FOURTH_DOWN_CONVERSION,
	PUNT_LANDING,
} from "../generated/fourthDownRates.ts";
import { nflSecondsLeft } from "../model/matchModel/nflSecondsLeft.ts";
import {
	fourthDownProbabilities,
	type FourthDownInput,
} from "./fourthDownChoice.ts";
import {
	averageKickerMakeProbability,
	forcedPlay,
	shouldNeverPunt,
} from "./fourthDownRules.ts";
import { TENDENCY_SD } from "./fourthDownTendency.ts";
import { fourthDownValueGap, valueModelApplies } from "./fourthDownValue.ts";
import { maybeCallTimeout, timeoutSnap } from "./game/clock.ts";
import type { GameSim } from "./game/GameSim.ts";
import { Play } from "./game/Play.ts";
import {
	getFourthDownPlay,
	getRuleState,
	timePhaseOf,
} from "./game/playCalling.ts";
import { makeGame } from "./game/testing/game.ts";
import type { TimeoutSituation } from "./clockRules.ts";
import { chooseTimeout, timeoutRate } from "./timeoutCall.ts";

const SAMPLE_GAMES = 60;
const MIN_SAMPLE = 400;
const SKILLS = [-2, 0, 2];
const FIRST_QUARTER: TimeoutSituation = {
	quarter: 1,
	numPeriods: 4,
	minutesLeft: 8,
	quarterMinutes: 15,
	scoreDiff: 0,
};
const DRAW_STEPS = 400;
const EPSILON = 1e-9;

const withScheme = (game: GameSim, gameManagement?: number) => {
	for (const team of game.team) {
		team.scheme = {
			passLean: 0,
			fourthDown: 0,
			...(gameManagement === undefined ? {} : { gameManagement }),
		};
	}
	return game;
};

const countDraws = (seed: number) => {
	const rng = makeSeededRandom(seed);
	return vi.spyOn(Math, "random").mockImplementation(() => rng());
};

// The fourth downs the table decides in the first three quarters, as the sim reaches them
const inputAt = (game: GameSim): FourthDownInput | undefined => {
	const quarter = game.team[0].stat.ptsQtrs.length;
	const ptsDown =
		game.team[game.field.d].stat.pts - game.team[game.field.o].stat.pts;
	const rules = getRuleState(game, quarter, ptsDown);
	if (
		game.field.down !== 4 ||
		game.awaitingKickoff !== undefined ||
		!valueModelApplies(quarter, game.settings.numPeriods) ||
		forcedPlay(rules) !== undefined ||
		shouldNeverPunt(rules)
	) {
		return undefined;
	}
	const yardsToGoal = 100 - game.field.scrimmage;
	const make = averageKickerMakeProbability(yardsToGoal);
	return {
		toGo: game.field.toGo,
		yardsToGoal,
		scoreDiff: -ptsDown,
		phase: timePhaseOf(game, quarter),
		probMakeFieldGoal: make,
		probMakeFieldGoalAverageKicker: make,
		offenseEdge: 0,
		teamTendency: 0,
		goFactor: 1,
		neverPunt: false,
		management: {
			skill: 0,
			secondsLeft: nflSecondsLeft({
				period: quarter,
				clockSeconds: game.clockState.clock * 60,
				numPeriods: game.settings.numPeriods,
				quarterLengthMinutes: game.settings.quarterLength,
			}),
			timeoutsOffense: game.clockState.timeouts[game.field.o],
			timeoutsDefense: game.clockState.timeouts[game.field.d],
		},
	};
};

const sampleFourthDowns = () => {
	const inputs: FourthDownInput[] = [];
	vi.spyOn(Math, "random").mockImplementation(makeSeededRandom(3));
	for (let i = 0; i < SAMPLE_GAMES; i += 1) {
		const game: GameSim = makeGame({
			onPlay: () => {
				const input = inputAt(game);
				if (input) {
					inputs.push(input);
				}
			},
		});
		game.run();
	}
	vi.restoreAllMocks();
	return inputs;
};

const skilled = (
	input: FourthDownInput,
	skill: number,
	teamTendency = 0,
): FourthDownInput => ({
	...input,
	teamTendency,
	management: { ...input.management!, skill },
});

const goShare = (
	inputs: readonly FourthDownInput[],
	skill: number,
	tendency = 0,
) =>
	mean(
		inputs.map((i) => fourthDownProbabilities(skilled(i, skill, tendency)).go),
	)!;

const valueOf = (input: FourthDownInput) =>
	fourthDownValueGap(
		{ ...input, ...input.management! },
		{ conversion: FOURTH_DOWN_CONVERSION, puntLanding: PUNT_LANDING },
	) ?? 0;

const valueTaken = (inputs: readonly FourthDownInput[], skill: number) =>
	mean(
		inputs.map(
			(i) => fourthDownProbabilities(skilled(i, skill)).go * valueOf(i),
		),
	)!;

afterEach(() => {
	vi.restoreAllMocks();
});

describe("a coach at the norm changes nothing", () => {
	let inputs: FourthDownInput[] = [];
	beforeAll(() => {
		inputs = sampleFourthDowns();
	});

	test("the fourth-down odds are the same with no skill and with 0", () => {
		assert.isAbove(inputs.length, MIN_SAMPLE);
		for (const input of inputs) {
			const { management: _, ...without } = input;
			assert.deepStrictEqual(
				fourthDownProbabilities(skilled(input, 0)),
				fourthDownProbabilities(without),
			);
		}
	});

	test("the timeout choice is the same with no skill and with 0", () => {
		for (let i = 0; i < DRAW_STEPS; i += 1) {
			const choice = {
				situation: FIRST_QUARTER,
				left: { offense: 3, defense: 3 },
				clockClass: "running",
				draw: i / (DRAW_STEPS * 20),
			} as const;
			assert.strictEqual(
				chooseTimeout({ ...choice, management: { offense: 0, defense: 0 } }),
				chooseTimeout(choice),
			);
		}
	});

	test("a seeded game draws the same stream and ends the same", () => {
		const play = (gameManagement?: number) => {
			const draws = countDraws(5);
			const result = withScheme(makeGame(), gameManagement).run();
			const used = draws.mock.calls.length;
			draws.mockRestore();
			return { used, stats: result.team.map((t) => t.stat) };
		};
		assert.deepStrictEqual(play(0), play());
	});
});

describe("a skilled coach draws no more than a neutral one", () => {
	test("one draw for a fourth-down choice", () => {
		for (const skill of SKILLS) {
			const game = withScheme(makeGame(), skill);
			game.awaitingKickoff = undefined;
			game.field.down = 4;
			game.field.toGo = 2;
			game.field.scrimmage = 55;
			game.clockState.clock = 8;
			const draws = countDraws(1);
			getFourthDownPlay(game, 1, 0, false);
			assert.strictEqual(draws.mock.calls.length, 1, `skill ${skill}`);
			draws.mockRestore();
		}
	});

	test("one draw for a timeout chance after a play that stopped the clock", () => {
		for (const skill of SKILLS) {
			const game = withScheme(makeGame(), skill);
			game.currentPlay = new Play(game);
			game.clockState.clock = 8;
			const draws = countDraws(1);
			maybeCallTimeout(game, timeoutSnap(game), {
				stopped: true,
				dt: 0.1,
				kneel: false,
				runoff: 0,
			});
			assert.strictEqual(draws.mock.calls.length, 1, `skill ${skill}`);
			draws.mockRestore();
		}
	});
});

describe("timeouts", () => {
	const calls = (situation: TimeoutSituation, skill: number, draw: number) =>
		chooseTimeout({
			situation,
			left: { offense: 3, defense: 0 },
			clockClass: "running",
			draw,
			management: { offense: skill },
		});
	const rate = (situation: TimeoutSituation) =>
		timeoutRate(situation, "offense", "running", 3);

	test("a good coach calls fewer in the first and third quarters", () => {
		for (const quarter of [1, 3]) {
			const situation = { ...FIRST_QUARTER, quarter };
			const kept = rate(situation) * (1 - EARLY_TIMEOUT_SPREAD);
			assert.strictEqual(calls(situation, 1, kept - EPSILON), "offense");
			assert.isUndefined(calls(situation, 1, kept + EPSILON));
		}
	});

	test("the end of a half is left as it is", () => {
		for (const quarter of [2, 4, 5]) {
			const situation = { ...FIRST_QUARTER, quarter, minutesLeft: 1.5 };
			const edge = rate(situation);
			assert.strictEqual(calls(situation, 3, edge - EPSILON), "offense");
			assert.isUndefined(calls(situation, 3, edge + EPSILON));
		}
	});

	test("a very poor coach's chance stops at 0 and leaves the other side's whole", () => {
		const defense = timeoutRate(FIRST_QUARTER, "defense", "running", 3);
		const choose = (draw: number) =>
			chooseTimeout({
				situation: FIRST_QUARTER,
				left: { offense: 3, defense: 3 },
				clockClass: "running",
				draw,
				management: { offense: 2 / EARLY_TIMEOUT_SPREAD },
			});
		assert.strictEqual(choose(0), "defense");
		assert.strictEqual(choose(defense - EPSILON), "defense");
		assert.isUndefined(choose(defense + EPSILON));
	});
});

describe("fourth downs", () => {
	let inputs: FourthDownInput[] = [];
	beforeAll(() => {
		inputs = sampleFourthDowns();
	});

	// A league's 32 coaches, centred as drawn traits are
	const LEAGUE = [-2.1, -1.7, -1.4, -1.2, -1, -0.9, -0.8, -0.6]
		.concat([-0.5, -0.4, -0.3, -0.25, -0.2, -0.15, -0.1, -0.05])
		.flatMap((s) => [s, -s]);

	test("a league of coaches goes for it as often as a neutral one", () => {
		assert.lengthOf(LEAGUE, 32);
		const league = mean(LEAGUE.map((s) => goShare(inputs, s)))!;
		assert.closeTo(league, goShare(inputs, 0), 0.002);
	});

	test("game management picks better spots without going much more or less", () => {
		for (const skill of [-2, 2]) {
			assert.closeTo(goShare(inputs, skill), goShare(inputs, 0), 0.01);
		}
		assert.isAbove(valueTaken(inputs, 2), valueTaken(inputs, 0));
		assert.isAbove(valueTaken(inputs, 0), valueTaken(inputs, -2));
	});

	test("aggressiveness still decides how often a team goes", () => {
		const aggressive = goShare(inputs, 0, 2 * TENDENCY_SD);
		assert.isAbove(aggressive - goShare(inputs, 0), 0.04);
	});

	test("the final period and overtime are left to the table", () => {
		const plays = (skill: number, quarter: number) => {
			const game = withScheme(makeGame(), skill);
			game.awaitingKickoff = undefined;
			game.field.down = 4;
			game.field.toGo = 1;
			game.field.scrimmage = 55;
			game.clockState.clock = 8;
			game.team[0].stat.ptsQtrs = Array.from({ length: quarter }, () => 0);
			vi.spyOn(Math, "random").mockImplementation(makeSeededRandom(1));
			return Array.from({ length: DRAW_STEPS }, () =>
				getFourthDownPlay(game, quarter, 0, false),
			);
		};
		for (const quarter of [4, 5]) {
			assert.deepStrictEqual(plays(3, quarter), plays(0, quarter));
		}
		assert.notDeepEqual(plays(3, 1), plays(0, 1));
	});
});
