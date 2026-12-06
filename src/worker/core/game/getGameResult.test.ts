import { beforeAll, expect, test } from "vitest";
import { genTwoTeams } from "../../../test/engine/gameSimTestUtils.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import { getGameResult } from "./getGameResult.ts";
import loadTeams from "./loadTeams.ts";
import type { LoadedTeam } from "./types.ts";
import { gameSimToBoxScore } from "./writeGameStats.ts";

const GID = 17;
const OTHER_GID = 18;
const LEAGUE_SEED = 90210;
const OTHER_LEAGUE_SEED = 90211;

let teams: [LoadedTeam, LoadedTeam];

beforeAll(async () => {
	await genTwoTeams();
	const loaded = await loadTeams([0, 1], {});
	teams = [loaded[0]!, loaded[1]!];
});

const boxScoreOf = async (gid: number, seed = LEAGUE_SEED) => {
	g.setWithoutSavingToDB("scoutingSeed", seed);
	const result = getGameResult({
		gid,
		day: 1,
		teams: helpers.deepCopy(teams),
		doPlayByPlay: true,
	});
	const { gameStats } = await gameSimToBoxScore(result, 0);
	return { gameStats, playByPlay: result.playByPlay };
};

test("the same game id in the same league state plays the same game", async () => {
	const first = await boxScoreOf(GID);
	const second = await boxScoreOf(GID);
	expect(second).toEqual(first);
});

test("another game id or another league seed plays another game", async () => {
	const base = await boxScoreOf(GID);
	expect((await boxScoreOf(OTHER_GID)).playByPlay).not.toEqual(base.playByPlay);
	expect((await boxScoreOf(GID, OTHER_LEAGUE_SEED)).playByPlay).not.toEqual(
		base.playByPlay,
	);
});
