import {
	GameSim,
	type PlayObserver,
	type PlayResolver,
} from "@fne/football/sim";
import loadTeams from "../../worker/core/game/loadTeams.ts";
import { toGameSimTeam } from "../../worker/core/game/getGameResult.ts";
import g from "../../worker/util/g.ts";
import helpers from "../../worker/util/helpers.ts";
import { idb } from "../../worker/db/idb.ts";
import { resetCache, resetG } from "../helpers.ts";
import { DEFAULT_LEVEL } from "@fne/football";
import { range } from "../../common/utils.ts";
import { shuffle } from "../../common/random.ts";
import { createRandomPlayers } from "../../worker/core/league/create/createRandomPlayers.ts";
import type { PlayerWithoutKey } from "../../common/types/player.ts";
import { gameSimSettings } from "../../worker/core/game/gameSimSettings.ts";
import develop from "../../worker/core/player/develop.ts";
import generate from "../../worker/core/team/generate.ts";
import genSeasonRow from "../../worker/core/team/genSeasonRow.ts";
import genStatsRow from "../../worker/core/team/genStatsRow.ts";
import rosterAutoSort from "../../worker/core/team/rosterAutoSort.ts";

export type Matchup = readonly [number, number];

export const genRosterPlayers = async () => {
	resetG();
	const teamsDefault = helpers.getTeamsDefault();
	await resetCache({ teams: teamsDefault.map(generate) });
	return createRandomPlayers({
		activeTids: range(teamsDefault.length),
		teams: teamsDefault.map((t) => ({ tid: t.tid })),
	});
};

const toRosterPlayer = (p: PlayerWithoutKey): PlayerWithoutKey => ({
	...structuredClone(p),
	contractDemand: {
		amount: p.contractDemand?.amount ?? g.get("minContract"),
		exp: g.get("season") + 1,
	},
});

// God mode makes loadTeams report true ovrs, so the roster strength the bench compares with game results is not a fuzzed estimate for the user's team
export const loadRosters = async (players: readonly PlayerWithoutKey[]) => {
	g.setWithoutSavingToDB("godMode", true);
	const teamsDefault = helpers.getTeamsDefault();
	await resetCache({
		players: players.map(toRosterPlayer),
		teams: teamsDefault.map(generate),
		teamSeasons: teamsDefault.map((t) => genSeasonRow(t)),
		teamStats: teamsDefault.map((t) => genStatsRow(t.tid)),
	});
	await Promise.all(teamsDefault.map((t) => rosterAutoSort(t.tid)));
	return teamsDefault.length;
};

export const genLeague = async () => loadRosters(await genRosterPlayers());

export const leagueSize = () => helpers.getTeamsDefault().length;

export const drawMatchup = (numTeams: number): Matchup => {
	const tids = range(numTeams);
	shuffle(tids);
	return [tids[0]!, tids[1]!];
};

export const initGameSim = async (
	matchup: Matchup,
	doPlayByPlay = true,
	onPlay?: PlayObserver,
	resolver?: PlayResolver,
) => {
	const loaded = await loadTeams([...matchup], {});
	const teams = matchup.map((tid) => loaded[tid]!);
	const ovrs = teams.map((t) => t.ovr);
	const sim = new GameSim({
		gid: 0,
		teams: [toGameSimTeam(teams[0]!), toGameSimTeam(teams[1]!)],
		baseInjuryRate: g.get("injuryRate"),
		settings: gameSimSettings(),
		doPlayByPlay,
		homeCourtFactor: 1,
		allStarGame: false,
		neutralSite: false,
		// Tests swap Math.random after building a game, so the stream is looked up at each draw
		rng: () => Math.random(),
		onPlay,
		resolver,
	});
	return { sim, ovrs };
};

// One season of aging for a team's players, so the next block of games is played by older players with new ratings
// pot is never read by the bench, so it is skipped
export const developTeam = async (tid: number) => {
	const players = await idb.cache.players.indexGetAll("playersByTid", tid);
	for (const p of players) {
		const next = helpers.deepCopy(p.ratings.at(-1)!);
		next.season += 1;
		p.ratings.push(next);
		develop(p, 1, false, DEFAULT_LEVEL, true);
		await idb.cache.players.put(p);
	}
	await rosterAutoSort(tid);
};
