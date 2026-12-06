import { fourthDownProbabilities, offenseEdge } from "../fourthDownChoice.ts";
import { teamGoTendency } from "../fourthDownTendency.ts";
import { type GameSim } from "./GameSim.ts";
import { startersTalent } from "./lineup.ts";
import { Play } from "./Play.ts";
import { timePhaseOf, getFourthDownPlay } from "./playCalling.ts";
import { makeSeededRandom } from "@fne/kernel";
import { afterEach, assert, describe, test, vi } from "vitest";
import { makeGame } from "./testing/game.ts";

const DRAWS = 4000;
const SHARE_TOLERANCE = 0.035;

type Spot = {
	toGo: number;
	yardsToGoal: number;
	scoreDiff?: number;
	quarter?: number;
	clock?: number;
};

const setUp = ({
	toGo,
	yardsToGoal,
	scoreDiff = 0,
	quarter = 1,
	clock = 10,
}: Spot) => {
	const game = makeGame();
	game.awaitingKickoff = undefined;
	game.field.o = 0;
	game.field.d = 1;
	game.field.down = 4;
	game.field.toGo = toGo;
	game.field.scrimmage = 100 - yardsToGoal;
	game.clockState.clock = clock;
	game.team[0].stat.pts = 20 + scoreDiff;
	game.team[1].stat.pts = 20;
	game.team[0].stat.ptsQtrs = Array.from({ length: quarter }, () => 0);
	game.team[1].stat.ptsQtrs = Array.from({ length: quarter }, () => 0);
	return game;
};

const frequencies = (game: GameSim, neverPunt = false) => {
	vi.spyOn(Math, "random").mockImplementation(makeSeededRandom(1));
	const quarter = game.team[0].stat.ptsQtrs.length;
	const ptsDown = game.team[1].stat.pts - game.team[0].stat.pts;
	const counts = { go: 0, fieldGoal: 0, punt: 0 };
	for (let i = 0; i < DRAWS; i += 1) {
		const play = getFourthDownPlay(game, quarter, ptsDown, neverPunt);
		counts[play ?? "go"] += 1;
	}
	return {
		go: counts.go / DRAWS,
		fieldGoal: counts.fieldGoal / DRAWS,
		punt: counts.punt / DRAWS,
	};
};

describe("getFourthDownPlay", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	test("go, field goal and punt come out at the modelled shares", () => {
		const game = setUp({ toGo: 3, yardsToGoal: 38 });
		const probMake = 0.55;
		game.rules.probMadeFieldGoal = () => probMake;
		const expected = fourthDownProbabilities({
			toGo: 3,
			yardsToGoal: 38,
			scoreDiff: 0,
			phase: timePhaseOf(game, 1),
			probMakeFieldGoal: probMake,
			probMakeFieldGoalAverageKicker: probMake,
			offenseEdge: offenseEdge(
				3,
				startersTalent(game).composites.offense,
				startersTalent(game).composites.defense,
			),
			teamTendency: teamGoTendency({
				lid: game.settings.lid,
				tid: game.team[0].id,
				season: game.settings.season,
			}),
			goFactor: game.settings.fourthDownFactor,
			neverPunt: false,
		});
		const observed = frequencies(game);
		assert.closeTo(observed.go, expected.go, SHARE_TOLERANCE);
		assert.closeTo(observed.fieldGoal, expected.fieldGoal, SHARE_TOLERANCE);
		assert.closeTo(observed.punt, expected.punt, SHARE_TOLERANCE);
	});

	test("never tries a field goal without a healthy kicker", () => {
		const game = setUp({ toGo: 7, yardsToGoal: 12 });
		for (const kicker of game.team[0].depth.K) {
			kicker.injured = true;
		}
		const observed = frequencies(game);
		assert.strictEqual(observed.fieldGoal, 0);
		assert.isAbove(observed.punt, 0);
	});

	test("never punts through getPlayType when trailing late with no time to get the ball back", () => {
		const game = setUp({
			toGo: 8,
			yardsToGoal: 70,
			scoreDiff: -3,
			quarter: 4,
			clock: 1,
		});
		game.clockState.timeouts[0] = 0;
		game.currentPlay = new Play(game);
		vi.spyOn(Math, "random").mockImplementation(makeSeededRandom(3));
		const plays = Array.from({ length: DRAWS }, () => game.getPlayType());
		assert.notInclude(plays, "punt");
		assert.include(plays, "pass");
	});

	test("when it never punts the choice is go or kick only", () => {
		const game = setUp({ toGo: 8, yardsToGoal: 20 });
		const observed = frequencies(game, true);
		assert.strictEqual(observed.punt, 0);
		assert.closeTo(observed.go + observed.fieldGoal, 1, 1e-9);
	});
});
