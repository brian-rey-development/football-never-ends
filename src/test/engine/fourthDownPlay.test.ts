import { makeSeededRandom } from "@fne/kernel";
import { afterEach, assert, beforeAll, describe, test, vi } from "vitest";
import { genTwoTeams, initGameSim } from "./gameSimTestUtils.ts";
import type { GameSim } from "@fne/football/sim";
import { getFourthDownPlay } from "@fne/football/sim";
import g from "../../worker/util/g.ts";
import { withSeededRandom } from "../helpers.ts";

const DRAWS = 4000;
const TEAM_SEED = 7;
const FIRST_QUARTER = 1;
const TIE = 0;

// The plain fixture kicker in @fne/football barely misses from the 12, so this one needs a generated roster's kicker
const fourthAndSevenAtTheTwelve = async () => {
	const game = await initGameSim();
	game.awaitingKickoff = undefined;
	game.field.o = 0;
	game.field.d = 1;
	game.field.down = 4;
	game.field.toGo = 7;
	game.field.scrimmage = 88;
	game.clockState.clock = 10;
	game.team[0].stat.pts = 20;
	game.team[1].stat.pts = 20;
	game.team[0].stat.ptsQtrs = [0];
	game.team[1].stat.ptsQtrs = [0];
	return game;
};

const fieldGoalShare = (game: GameSim) => {
	vi.spyOn(Math, "random").mockImplementation(makeSeededRandom(1));
	const plays = Array.from({ length: DRAWS }, () =>
		getFourthDownPlay(game, FIRST_QUARTER, TIE, false),
	);
	return plays.filter((play) => play === "fieldGoal").length / DRAWS;
};

describe("getFourthDownPlay with a generated roster", () => {
	beforeAll(async () => {
		await withSeededRandom(TEAM_SEED, genTwoTeams);
	});

	afterEach(() => {
		vi.restoreAllMocks();
		g.setWithoutSavingToDB("fgAccuracyFactor", 1);
	});

	test("a lower league-wide fgAccuracyFactor lowers field goal attempts", async () => {
		const normal = fieldGoalShare(await fourthAndSevenAtTheTwelve());
		g.setWithoutSavingToDB("fgAccuracyFactor", 0.5);
		const inaccurate = fieldGoalShare(await fourthAndSevenAtTheTwelve());
		assert.isBelow(inaccurate, normal - 0.05);
	});
});
