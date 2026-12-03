import {
	COLA_ALPHA,
	COLA_OPT_OUT_PENALTY,
	PHASE,
} from "../../../common/constants.ts";
import type { Team } from "../../../common/types/team.ts";
import { range, assertDefined } from "../../../common/utils.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import logEvent from "../../util/logEvent.ts";
import getNumPlayoffTeams from "../season/getNumPlayoffTeams.ts";

// All teams up to the final 3 rounds of playoffs
export const getNumColaLotteryTeams = async () => {
	const numPlayoffRounds = g.get("numGamesPlayoffSeries", "current").length;
	let numPlayoffTeams;
	if (numPlayoffRounds <= 3) {
		// This handles byes
		numPlayoffTeams = (await getNumPlayoffTeams(g.get("season")))
			.numPlayoffTeams;
	} else {
		// Final 3 rounds
		numPlayoffTeams = 2 ** 3;
	}

	return g.get("numActiveTeams") - numPlayoffTeams;
};

const logChange = (
	before: number,
	after: number,
	t: Team,
	direction: "increased" | "decreased",
	reason: string,
) => {
	const text = `The lottery chances for the <a href="${helpers.leagueUrl([
		"roster",
		`${t.abbrev}_${t.tid}`,
		g.get("season"),
	])}">${t.name}</a> ${direction} from ${before} to ${after}${reason}.`;

	logEvent({
		type: "draftLottery",
		text,
		showNotification: false,
		pids: [],
		tids: [t.tid],
		score: 0,
	});
};

type ColaLottery = Extract<NonNullable<Team["draftLottery"]>, { type: "cola" }>;

const ensureColaLottery = (t: Team): ColaLottery => {
	if (t.draftLottery?.type !== "cola") {
		t.draftLottery = {
			type: "cola",
			chances: 0,
		};
	}
	return t.draftLottery;
};

// Champion gets their lottery chances multiplied by 0. Loser of the finals, 0.25. Loser of the semifinals, 0.5. Loser of the quarterfinals, 0.75.
const PLAYOFF_FACTORS = [0.75, 0.5, 0.25, 0];

const applyPlayoffResult = (
	t: Team,
	playoffRoundsWon: number,
	offset: number,
) => {
	const lottery = ensureColaLottery(t);
	const before = lottery.chances;

	const factor = PLAYOFF_FACTORS[playoffRoundsWon - offset];
	if (playoffRoundsWon >= 0 && factor !== undefined) {
		lottery.chances = Math.round(lottery.chances * factor);
		const reason = " due to their playoff success";
		logChange(before, lottery.chances, t, "decreased", reason);
	} else {
		lottery.chances += COLA_ALPHA;
		logChange(before, lottery.chances, t, "increased", "");
	}
};

// Call this at the end of the playoffs
export const updateColaAfterPlayoffs = async () => {
	if (g.get("draftType") !== "cola") {
		return;
	}

	const numPlayoffRounds = g.get("numGamesPlayoffSeries", "current").length;

	// Add this to playoffRoundsWon and we can index into PLAYOFF_FACTORS
	const offset = numPlayoffRounds - PLAYOFF_FACTORS.length + 1;

	const teamSeasons = await idb.merged.teamSeasons.getAll({
		season: g.get("season"),
	});
	for (const row of teamSeasons) {
		const t = await idb.cache.teams.get(row.tid);
		assertDefined(t);
		applyPlayoffResult(t, row.playoffRoundsWon, offset);

		await idb.cache.teams.put(t);
	}
};

// Top 4 picks have their draft index multiplied by this amount
const DRAFT_LOTTERY_FACTORS = [0, 0.25, 0.5, 0.75];

const lowerChancesOfLotteryWinners = async (tids: number[]) => {
	for (const [i, tid] of tids.entries()) {
		const factor = DRAFT_LOTTERY_FACTORS[i];
		if (factor === undefined) {
			continue;
		}

		const t = await idb.cache.teams.get(tid);
		assertDefined(t);
		const lottery = ensureColaLottery(t);
		const before = lottery.chances;
		lottery.chances = Math.round(lottery.chances * factor);
		await idb.cache.teams.put(t);

		const reason = ` due to winning the ${helpers.ordinal(i + 1)} pick`;
		logChange(before, lottery.chances, t, "decreased", reason);
	}
};

const penalizeOptOut = (t: Team, lottery: ColaLottery) => {
	const before = lottery.chances;
	lottery.chances = Math.max(0, lottery.chances - COLA_OPT_OUT_PENALTY);

	const reason = " due to opting out of the lottery";
	logChange(before, lottery.chances, t, "decreased", reason);

	delete lottery.optOut;
};

// Reset colaOptOut
const resetColaOptOut = async () => {
	const teams = await idb.cache.teams.getAll();
	for (const t of teams) {
		if (t.draftLottery?.type === "cola" && t.draftLottery.optOut) {
			penalizeOptOut(t, t.draftLottery);

			await idb.cache.teams.put(t);
		}
	}
};

export const updateColaAfterLottery = async (tids: number[]) => {
	await lowerChancesOfLotteryWinners(tids);
	await resetColaOptOut();
};

type TeamSeasonRow = { tid: number; season: number; playoffRoundsWon: number };

const getColaAfterPlayoffs = (cola: number, row: TeamSeasonRow) => {
	if (row.playoffRoundsWon < 0) {
		return cola + COLA_ALPHA;
	}

	const numPlayoffRounds = g.get("numGamesPlayoffSeries", row.season).length;
	const offset = numPlayoffRounds - PLAYOFF_FACTORS.length + 1;
	const factor = PLAYOFF_FACTORS[row.playoffRoundsWon - offset];
	if (factor === undefined) {
		// In the lottery
		return cola + COLA_ALPHA;
	}
	// In the final 3 rounds of playoffs
	return Math.round(cola * factor);
};

// Increase/decrease based on playoff success
const applyPlayoffSuccess = (
	colaByTid: Record<number, number>,
	teams: Team[],
	teamSeasons: TeamSeasonRow[],
) => {
	for (const row of teamSeasons) {
		const t = teams[row.tid]!;
		if (t.disabled) {
			continue;
		}

		colaByTid[t.tid] = getColaAfterPlayoffs(colaByTid[t.tid] ?? 0, row);
	}
};

// Decrease based on lotery success
const applyLotterySuccess = async (
	colaByTid: Record<number, number>,
	season: number,
) => {
	const players = await idb.merged.players.getAll({ draftYear: season });
	for (const p of players) {
		if (p.draft.round === 1 && p.draft.pick <= 4) {
			const factor = DRAFT_LOTTERY_FACTORS[p.draft.pick - 1];
			assertDefined(factor);
			const tid = p.draft.tid;
			colaByTid[tid] ??= 0;
			colaByTid[tid] = Math.round(colaByTid[tid] * factor);
		}
	}
};

const computeColaByTid = async (teams: Team[]) => {
	// Look back to the past 20 completed seasons
	const season = g.get("season");
	const offset = g.get("phase") <= PHASE.PLAYOFFS ? -1 : 0;
	const seasons = [season - 20 + offset, season + offset] as const;

	const colaByTid: Record<number, number> = {};

	for (const season of range(seasons[0], seasons[1] + 1)) {
		const teamSeasons = await idb.merged.teamSeasons.getAll({ season });
		if (teamSeasons.length === 0) {
			// No log of playoff history, so just skip this season
			continue;
		}

		applyPlayoffSuccess(colaByTid, teams, teamSeasons);

		await applyLotterySuccess(colaByTid, season);
	}
	return colaByTid;
};

export const initializeCola = async () => {
	const teams = await idb.cache.teams.getAll();
	const colaByTid = await computeColaByTid(teams);

	for (const t of teams) {
		// type check is for importing leagues, cause this gets run but might already have a value
		if (t.disabled || t.draftLottery?.type === "cola") {
			continue;
		}

		t.draftLottery = {
			type: "cola",
			chances: colaByTid[t.tid] ?? 0,
		};
		await idb.cache.teams.put(t);
	}
};

export const disableCola = async () => {
	const teams = await idb.cache.teams.getAll();

	for (const t of teams) {
		if (t.draftLottery?.type === "cola") {
			delete t.draftLottery;
			await idb.cache.teams.put(t);
		}
	}
};
