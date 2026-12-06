import "fake-indexeddb/auto";
import { afterAll, beforeAll, expect, test } from "vitest";
import { PHASE } from "../../../common/constants.ts";
import {
	cleanup,
	createSimLeague,
	PRO_ONLY,
} from "../../../test/smoke-helpers.ts";
import {
	LEAGUE_SETUP_TIMEOUT_MS,
	SIMULATION_TIMEOUT_MS,
} from "../../../test/timeouts.ts";
import { idb } from "../../db/idb.ts";
import helpers from "../../util/helpers.ts";
import newPhase from "../phase/newPhase.ts";
import getSchedule from "../season/getSchedule.ts";
import checkRosterSizes from "../team/checkRosterSizes.ts";
import { getGameResult } from "./getGameResult.ts";
import loadTeams from "./loadTeams.ts";
import play from "./play.ts";
import type { GameResults, LoadedTeam } from "./types.ts";
import { gameSimToBoxScore } from "./writeGameStats.ts";
import writePlayerStats from "./writePlayerStats.ts";
import type { Game } from "../../../common/types/game.ts";

beforeAll(async () => {
	await createSimLeague("Replay", PRO_ONLY);
	await newPhase(PHASE.REGULAR_SEASON, {});
}, LEAGUE_SETUP_TIMEOUT_MS);

afterAll(cleanup);

// A day sorts the AI depth charts before it loads the teams, and a second sort changes nothing, so the teams loaded here are the ones the day plays
const firstGameWithTeams = async () => {
	await checkRosterSizes("user");
	await checkRosterSizes("other");
	const [game] = await getSchedule(true);
	const { gid, day, homeTid, awayTid } = game!;
	const loaded = await loadTeams([homeTid, awayTid], {});
	const teams: [LoadedTeam, LoadedTeam] = [loaded[homeTid]!, loaded[awayTid]!];
	const players = helpers.deepCopy(await idb.cache.players.getAll());
	return { gid, day, players, teams: helpers.deepCopy(teams) };
};

const newlyInjured = (teams: Game["teams"]) =>
	teams.flatMap((t) =>
		t.players.filter((p) => p.injury.newThisGame).map((p) => p.pid),
	);

const injuredInSim = (result: GameResults) =>
	result.team.flatMap((t) =>
		t.player.filter((p) => p.injured).map((p) => p.id),
	);

// After the game the season writes who is hurt and marks feats. Putting the players back as the day found them and writing the replayed game again redoes that from the same streams.
test(
	"a game played alone from its seed gives the whole box score the season saved, injuries and feats included",
	async () => {
		const { gid, day, players, teams } = await firstGameWithTeams();
		await play(1, {});
		const saved = (await idb.cache.games.get(gid))!;
		const replayed = getGameResult({ gid, day, teams });
		await idb.cache.players.putAll(players);
		await writePlayerStats([replayed], {});
		const { gameStats } = await gameSimToBoxScore(replayed, saved.att);
		expect(newlyInjured(saved.teams).length).toBeGreaterThan(0);
		expect(gameStats.teams).toEqual(saved.teams);
		expect(gameStats.overtimes).toBe(saved.overtimes);
		expect(injuredInSim(replayed)).toEqual(newlyInjured(saved.teams));
	},
	SIMULATION_TIMEOUT_MS,
);
