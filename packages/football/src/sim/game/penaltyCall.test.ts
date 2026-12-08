import { makeSeededRandom, type Rng } from "@fne/kernel";
import { assert, describe, test } from "vitest";
import type { TeamNum } from "../../playByPlay.ts";
import { penaltiesByPlayType } from "../penalties.ts";
import type { PenaltyPlayType, TeamGameSim } from "../types.ts";
import { GameSim } from "./GameSim.ts";
import { makeTeams, TEST_SETTINGS } from "./testing/fixtures.ts";

type Factors = [number?, number?];

const SEEDS = Array.from({ length: 150 }, (_, i) => 1000 + i);
const FEW_SEEDS = SEEDS.slice(0, 30);
const TEAMS: TeamNum[] = [0, 1];
const RAISED_FACTOR = 2;
const MIN_RAISED_RATIO = 1.7;
// About three standard errors of a ratio of two totals of some 800 penalties
const UNTOUCHED_TOLERANCE = 0.14;
const NEVER_CALLS = 0.999999;
const ALWAYS_CALLS = 0;

const withFactors = (factors: Factors) => {
	const teams = makeTeams();
	for (const t of TEAMS) {
		const penaltyFactor = factors[t];
		if (penaltyFactor !== undefined) {
			teams[t] = { ...teams[t], penaltyFactor } satisfies TeamGameSim;
		}
	}
	return teams;
};

const newGame = (rng: Rng, factors: Factors) =>
	new GameSim({
		gid: 1,
		teams: withFactors(factors),
		doPlayByPlay: true,
		homeCourtFactor: 1,
		neutralSite: false,
		allStarGame: false,
		baseInjuryRate: 0,
		settings: TEST_SETTINGS,
		rng,
	});

const countingRng = (next: Rng) => {
	const counter = { draws: 0 };
	const rng = () => {
		counter.draws += 1;
		return next();
	};
	return { rng, counter };
};

const replay = (seed: number, factors: Factors) => {
	const { rng, counter } = countingRng(makeSeededRandom(seed));
	const { team, playByPlay } = newGame(rng, factors).run();
	return {
		draws: counter.draws,
		stats: team.map((t) => t.stat),
		playByPlay,
	};
};

const onlyTeam = (t: TeamNum, factor: number): Factors =>
	t === 0 ? [factor] : [undefined, factor];

const penaltyTotals = (factors: Factors, seeds = SEEDS) =>
	seeds.reduce<[number, number]>(
		([first, second], seed) => {
			const { team } = newGame(makeSeededRandom(seed), factors).run();
			return [first + team[0].stat.pen!, second + team[1].stat.pen!];
		},
		[0, 0],
	);

const checkDraws = (
	playType: PenaltyPlayType,
	roll: number,
	factor?: number,
) => {
	const { rng, counter } = countingRng(() => roll);
	const game = newGame(rng, [factor, factor]);
	const before = counter.draws;
	game.rules.checkPenalties(playType);
	return counter.draws - before;
};

const PLAY_TYPES = Object.keys(penaltiesByPlayType) as PenaltyPlayType[];

describe("team penalty factor", () => {
	test("a factor of 1 replays the games of a team without one", () => {
		for (const seed of FEW_SEEDS) {
			assert.deepEqual(replay(seed, [1, 1]), replay(seed, []));
		}
	});

	test.each(PLAY_TYPES)(
		"the check on a %s draws the same whatever the factor",
		(playType) => {
			const chances = penaltiesByPlayType[playType].length;
			const calledDraws = checkDraws(playType, ALWAYS_CALLS);
			for (const factor of [0.5, 1, RAISED_FACTOR]) {
				assert.strictEqual(checkDraws(playType, NEVER_CALLS, factor), chances);
				assert.strictEqual(
					checkDraws(playType, ALWAYS_CALLS, factor),
					calledDraws,
				);
			}
		},
	);

	test.each(TEAMS)("team %i with a factor of 0 is never flagged", (t) => {
		const totals = penaltyTotals(onlyTeam(t, 0), FEW_SEEDS);
		assert.strictEqual(totals[t], 0);
		assert.isAbove(totals[1 - t]!, 0);
	});

	test("a factor above 1 raises that team and leaves the other alone", () => {
		const base = penaltyTotals([]);
		for (const t of TEAMS) {
			const raised = penaltyTotals(onlyTeam(t, RAISED_FACTOR));
			const other = 1 - t;
			assert.isAbove(raised[t] / base[t], MIN_RAISED_RATIO);
			assert.closeTo(raised[other]! / base[other]!, 1, UNTOUCHED_TOLERANCE);
		}
	});
});
