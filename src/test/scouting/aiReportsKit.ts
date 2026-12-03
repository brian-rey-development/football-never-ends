import { PLAYER } from "../../common/constants.ts";
import type { Player } from "../../common/types/player.ts";
import {
	mockIDBLeague,
	resetCache,
	resetG,
	withSeededRandom,
} from "../helpers.ts";
import { setScoutingLevels } from "../setScoutingLevels.ts";
import { idb } from "../../worker/db/idb.ts";
import g from "../../worker/util/g.ts";
import helpers from "../../worker/util/helpers.ts";
import local from "../../worker/util/local.ts";
import develop from "../../worker/core/player/develop.ts";
import { getConsensusValue } from "../../worker/core/player/teamPerception.ts";
import updateOvrMeanStd from "../../worker/core/player/updateOvrMeanStd.ts";
import { ensureAiReports } from "../../worker/core/scouting/aiSchedule.ts";
import playerGenerate from "../../worker/core/player/generate.ts";
import teamGenerate from "../../worker/core/team/generate.ts";
import genSeasonRow from "../../worker/core/team/genSeasonRow.ts";

export const SEASON = 2016;
export const USER = 0;
export const AI_TID = 5;
export const OTHER_AI_TID = 6;
const NUM_PROSPECTS = 120;
const NUM_FREE_AGENTS = 80;
const NUM_ROSTERED = 90;
export const AI_PICK = 60;
const SEED = 20261204;
const PROSPECT_PID_START = 1000;
const FREE_AGENT_PID_START = 2000;
export const ROSTERED_PID_START = 3000;
export const WEEKS_IN_SEASON = 12;
export const WEEKS_FOR_REPEATS = 40;

// A team files at most one report on a player a week, and a season has fewer than this many weeks in the sports with the most
export const REPORTS_IN_A_SEASON = 60;

// Old enough that a report 15 seasons back was made when he was in the league
export const OLD_PLAYER_AGE = 36;

export const numTeams = () => helpers.getTeamsDefault().length;

export const makePlayer = (
	pid: number,
	tid: number,
	draftYear: number,
	age = 22,
) => {
	const p = playerGenerate(tid, age, draftYear, false);
	develop(p, 0);
	return { ...p, pid };
};

export const everyone = async () =>
	(await idb.cache.players.indexGetAll("playersByTid", [
		PLAYER.UNDRAFTED,
		Infinity,
	])) as Player[];

export const reportsOf = (p: Player, tid: number) =>
	p.aiScoutingReports?.[tid] ?? [];

export const countOf = (p: Player, tid: number) =>
	reportsOf(p, tid).reduce((total, report) => total + report.count, 0);

export const reportedBy = async (tid: number) =>
	(await everyone()).filter((p) => countOf(p, tid) > 0);

export const totalReportsBy = async (tid: number) =>
	(await everyone()).reduce((total, p) => total + countOf(p, tid), 0);

const makePlayers = () => {
	const players: Player[] = [];
	for (let i = 0; i < NUM_PROSPECTS; i++) {
		players.push(makePlayer(PROSPECT_PID_START + i, PLAYER.UNDRAFTED, SEASON));
	}
	for (let i = 0; i < NUM_FREE_AGENTS; i++) {
		players.push(
			makePlayer(FREE_AGENT_PID_START + i, PLAYER.FREE_AGENT, SEASON - 3),
		);
	}
	for (let i = 0; i < NUM_ROSTERED; i++) {
		players.push(
			makePlayer(ROSTERED_PID_START + i, i % numTeams(), SEASON - 3),
		);
	}
	return players;
};

export const setup = async (phase: number, pick = AI_PICK - numTeams()) => {
	resetG();
	g.setWithoutSavingToDB("lid", 1);
	g.setWithoutSavingToDB("season", SEASON);
	g.setWithoutSavingToDB("userTid", USER);
	g.setWithoutSavingToDB("userTids", [USER]);
	g.setWithoutSavingToDB("phase", phase as 0);
	local.playerOvrMeanStdStale = true;
	const players = await withSeededRandom(SEED, makePlayers);
	await resetCache({
		players,
		teams: helpers.getTeamsDefault().map(teamGenerate),
		teamSeasons: helpers
			.getTeamsDefault()
			.map((t, tsid) => ({ ...genSeasonRow(t, undefined, SEASON), tsid })),
	});
	idb.league = mockIDBLeague();
	await idb.cache.draftPicks.add({
		dpid: 0,
		tid: AI_TID,
		originalTid: AI_TID,
		round: 2,
		pick,
		season: SEASON,
	});
	local.scoutingLevels.clear();
	setScoutingLevels({});
};

export const marketRank = async () => {
	await updateOvrMeanStd();
	const prospects = (await everyone()).filter(
		(p) => p.tid === PLAYER.UNDRAFTED,
	);
	const ordered = prospects.toSorted(
		(a, b) => getConsensusValue(b) - getConsensusValue(a) || a.pid - b.pid,
	);
	return new Map(ordered.map((p, i) => [p.pid, i + 1]));
};

const resetClock = () => {
	g.setWithoutSavingToDB("aiScoutingClock", { season: -1, phase: -1, days: 0 });
};

// One more week of reports in the phase the league is in, as if its clock had been started afresh
export const fileAWeek = async () => {
	resetClock();
	await ensureAiReports();
};

export const spendWeeks = async (weeks: number) => {
	for (let week = 0; week < weeks; week++) {
		await fileAWeek();
	}
};
