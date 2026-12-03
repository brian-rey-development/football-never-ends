import type { PlayObserver } from "@fne/football/sim";
import { initGameSim as initMatchup } from "./calibrationLeague.ts";
import g from "../../worker/util/g.ts";
import helpers from "../../worker/util/helpers.ts";
import { resetCache, resetG } from "../helpers.ts";
import { range } from "../../common/utils.ts";
import { shuffle } from "../../common/random.ts";
import { createRandomPlayers } from "../../worker/core/league/create/createRandomPlayers.ts";
import playerGenerate from "../../worker/core/player/generate.ts";
import teamGenerate from "../../worker/core/team/generate.ts";
import genSeasonRow from "../../worker/core/team/genSeasonRow.ts";
import genStatsRow from "../../worker/core/team/genStatsRow.ts";
import rosterAutoSort from "../../worker/core/team/rosterAutoSort.ts";

const TEAMS_PER_GAME = 2;

export const genTwoTeams = async () => {
	resetG();
	g.setWithoutSavingToDB("season", 2013);
	const teamsDefault = helpers.getTeamsDefault().slice(0, 2);
	await resetCache({
		players: [
			...range(50).map(() => playerGenerate(0, 25, 2010, true)),
			...range(50).map(() => playerGenerate(1, 25, 2010, true)),
		],
		teams: teamsDefault.map(teamGenerate),
		teamSeasons: teamsDefault.map((t) => genSeasonRow(t)),
		teamStats: teamsDefault.map((t) => genStatsRow(t.tid)),
	});
};

export const initGameSim = async (
	doPlayByPlay = false,
	onPlay?: PlayObserver,
) => {
	const { sim } = await initMatchup([0, 1], doPlayByPlay, onPlay);
	return sim;
};

// Two random teams from a full generated league, so rosters have realistic position mixes and ratings
export const genLeagueTwoTeams = async () => {
	resetG();
	const teamsDefault = helpers.getTeamsDefault();
	await resetCache({ teams: teamsDefault.map(teamGenerate) });
	const players = await createRandomPlayers({
		activeTids: range(teamsDefault.length),
		teams: teamsDefault.map((t) => ({ tid: t.tid })),
	});
	const tids = range(g.get("numActiveTeams"));
	shuffle(tids);
	const picked = tids.slice(0, TEAMS_PER_GAME);
	const rosterTeams = teamsDefault.slice(0, TEAMS_PER_GAME);
	await resetCache({
		players: players
			.filter((p) => picked.includes(p.tid))
			.map((p) => ({
				...structuredClone(p),
				tid: picked.indexOf(p.tid),
				contractDemand: {
					amount: p.contractDemand?.amount ?? g.get("minContract"),
					exp: g.get("season") + 1,
				},
			})),
		teams: rosterTeams.map(teamGenerate),
		teamSeasons: rosterTeams.map((t) => genSeasonRow(t)),
		teamStats: rosterTeams.map((t) => genStatsRow(t.tid)),
	});
	await Promise.all(range(TEAMS_PER_GAME).map((tid) => rosterAutoSort(tid)));
};

// A full generated league with every team's roster sorted, for tests that look across teams
export const genLeague = async () => {
	resetG();
	const teamsDefault = helpers.getTeamsDefault();
	await resetCache({ teams: teamsDefault.map(teamGenerate) });
	const players = await createRandomPlayers({
		activeTids: range(teamsDefault.length),
		teams: teamsDefault.map((t) => ({ tid: t.tid })),
	});
	await resetCache({
		players: players.map((p) => ({
			...structuredClone(p),
			contractDemand: {
				amount: p.contractDemand?.amount ?? g.get("minContract"),
				exp: g.get("season") + 1,
			},
		})),
		teams: teamsDefault.map(teamGenerate),
		teamSeasons: teamsDefault.map((t) => genSeasonRow(t)),
		teamStats: teamsDefault.map((t) => genStatsRow(t.tid)),
	});
	await Promise.all(
		range(teamsDefault.length).map((tid) => rosterAutoSort(tid)),
	);
};

const FINAL_PERIOD_QUARTERS = [0, 0, 0, 0];

// A game set up in the late part of a half or the game, with the two-minute warning already past, the clock running and no penalties or fumbles
export type LateGameSetup = {
	quarters: number;
	offensePts: number;
	defensePts: number;
	scrimmage: number;
	clock: number;
	timeouts?: [number, number];
	onPlay?: PlayObserver;
};

export const setUp = async ({
	quarters,
	offensePts,
	defensePts,
	scrimmage,
	clock,
	timeouts = [0, 0],
	onPlay,
}: LateGameSetup) => {
	const game = await initGameSim(false, onPlay);
	game.awaitingKickoff = undefined;
	game.field.o = 0;
	game.field.d = 1;
	game.field.down = 1;
	game.field.toGo = 10;
	game.team[0].stat.pts = offensePts;
	game.team[1].stat.pts = defensePts;
	game.team[0].stat.ptsQtrs = FINAL_PERIOD_QUARTERS.slice(0, quarters);
	game.team[1].stat.ptsQtrs = FINAL_PERIOD_QUARTERS.slice(0, quarters);
	game.field.scrimmage = scrimmage;
	game.clockState.clock = clock;
	game.clockState.twoMinuteWarningHappened = true;
	game.clockState.isClockRunning = true;
	game.clockState.timeouts = [...timeouts];
	game.rules.checkPenalties = () => false;
	game.rules.probFumble = () => 0;
	return game;
};
