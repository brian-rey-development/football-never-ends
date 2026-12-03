import { clamp } from "@fne/kernel";
import { payContracts } from "../contract/index.ts";
import { PHASE, SALARY_CAP_SCALE } from "../../../common/constants.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import type {
	Team,
	TeamSeason,
	TeamStatsWithoutKey,
} from "../../../common/types/team.ts";
import type { GameResults } from "./types.ts";
import {
	getActualAttendance,
	getAutoTicketPrice,
	getBaseAttendance,
} from "./attendance.ts";
import { levelToAmount } from "../../../common/budgetLevels.ts";
import getWinner from "../../../common/getWinner.ts";
import { getAdjustedTicketPrice } from "../../../common/getAdjustedTicketPrice.ts";
import { isAllStarGame } from "@fne/football";
import { hasOppStat } from "./oppStat.ts";
import { formatAll } from "../player/format/index.ts";
import hasTies from "../season/hasTies.ts";
import genStatsRow from "../team/genStatsRow.ts";
import ovr from "../team/ovr.ts";

type TeamIndex = 0 | 1;

type Finances = {
	salaryPaid: number;
	scoutingPaid: number;
	coachingPaid: number;
	healthPaid: number;
	facilitiesPaid: number;
	merchRevenue: number;
	sponsorRevenue: number;
	nationalTvRevenue: number;
	localTvRevenue: number;
};

// Some things are only paid for regular season games.
const NO_FINANCES: Finances = {
	salaryPaid: 0,
	scoutingPaid: 0,
	coachingPaid: 0,
	healthPaid: 0,
	facilitiesPaid: 0,
	merchRevenue: 0,
	sponsorRevenue: 0,
	nationalTvRevenue: 0,
	localTvRevenue: 0,
};

// Auto ticket price applies to AI teams and to user teams that did not set their own
const setAutoTicketPrice = async (
	t: Team,
	teamSeason: TeamSeason,
	teamSeasons: TeamSeason[],
) => {
	if (t.autoTicketPrice === false && g.get("userTids").includes(t.tid)) {
		return;
	}

	t.budget.ticketPrice = await getAutoTicketPrice({
		hype: teamSeason.hype,
		pop: teamSeason.pop,
		stadiumCapacity: teamSeason.stadiumCapacity,
		teamSeasons,
		tid: teamSeason.tid,
	});
};

// Base on the home team, which is used for other revenue estimates
const getHomeBaseAttendanceAndPrice = async (
	t: Team,
	teamSeason: TeamSeason,
	teamSeasons: TeamSeason[],
) => {
	const playoffs = g.get("phase") === PHASE.PLAYOFFS;

	const baseAttendance = getBaseAttendance({
		hype: teamSeason.hype,
		pop: teamSeason.pop,
		playoffs,
	});
	await setAutoTicketPrice(t, teamSeason, teamSeasons);

	const adjustedTicketPrice = getAdjustedTicketPrice(
		t.budget.ticketPrice,
		playoffs,
	);
	return { baseAttendance, adjustedTicketPrice };
};

// Football targets:
// expenses: $350M
// national TV: $170M
// local TV: $50M
// ticket: $75M
// sponsorship: $25M
// merchandise: $25M
const getRevenueEstimates = (baseAttendance: number, salaryCap: number) => {
	const salaryCapFactor = salaryCap / SALARY_CAP_SCALE;

	// Only different for hockey
	const salaryCapFactor2 = salaryCapFactor;

	const nationalTvRevenue = (salaryCapFactor2 * 175000) / g.get("numGames");
	const localTvRevenue =
		(salaryCapFactor2 * ((5000 / g.get("numGames")) * baseAttendance)) /
		g.get("defaultStadiumCapacity");
	const sponsorRevenue =
		(salaryCapFactor2 * ((2500 / g.get("numGames")) * baseAttendance)) /
		g.get("defaultStadiumCapacity");
	const merchRevenue =
		(salaryCapFactor2 * ((2500 / g.get("numGames")) * baseAttendance)) /
		g.get("defaultStadiumCapacity");

	return { nationalTvRevenue, localTvRevenue, sponsorRevenue, merchRevenue };
};

type BudgetItem = "scouting" | "coaching" | "health" | "facilities";

const getBudgetPaid = (t: Team, item: BudgetItem, salaryCap: number) =>
	levelToAmount(t.budget[item], salaryCap) / g.get("numGames");

const getBudgetExpenses = (t: Team, salaryCap: number) => ({
	scoutingPaid: getBudgetPaid(t, "scouting", salaryCap),
	coachingPaid: getBudgetPaid(t, "coaching", salaryCap),
	healthPaid: getBudgetPaid(t, "health", salaryCap),
	facilitiesPaid: getBudgetPaid(t, "facilities", salaryCap),
});

const getRegularSeasonFinances = async (
	t: Team,
	tid: number,
	baseAttendance: number,
): Promise<Finances> => {
	if (g.get("phase") === PHASE.PLAYOFFS) {
		return NO_FINANCES;
	}

	// All in [thousands of dollars]
	const salaryCap = g.get("salaryCap");
	// Also records the payment in each contract
	const salaryPaid = await payContracts(tid);

	return {
		salaryPaid,
		...getBudgetExpenses(t, salaryCap),
		...getRevenueEstimates(baseAttendance, salaryCap),
	};
};

const nanToZero = (x: number) => (Number.isNaN(x) ? 0 : x);

// Avg winning percentage of last 0-2 seasons (as available)
const getPriorWinp = (teamSeasons: TeamSeason[]) => {
	if (teamSeasons.length <= 1) {
		return 0.5; // Default for new games
	}

	let winpOld = 0;
	for (let i = 0; i < teamSeasons.length - 1; i++) {
		winpOld += helpers.calcWinp(teamSeasons[i]!);
	}
	return winpOld / (teamSeasons.length - 1);
};

// Hype - relative to the expectations of prior seasons
const updateHype = (teamSeason: TeamSeason, teamSeasons: TeamSeason[]) => {
	const gp = helpers.getTeamSeasonGp(teamSeason);
	if (gp <= 5 || g.get("phase") === PHASE.PLAYOFFS) {
		return;
	}

	// It should never happen, but winp and winpOld sometimes turn up as NaN due to a duplicate season entry or the user skipping seasons
	const winp = nanToZero(helpers.calcWinp(teamSeason));
	const winpOld = nanToZero(getPriorWinp(teamSeasons));

	teamSeason.hype =
		teamSeason.hype + 0.01 * (winp - 0.55) + 0.015 * (winp - winpOld);
	teamSeason.hype = clamp(teamSeason.hype, 0, 1);
};

// Globally adjust revenue based on the number of games in the season and playoffs
const getSeasonLengthFactor = () => {
	if (g.get("phase") !== PHASE.PLAYOFFS) {
		// defaultGameAttributes.numGames, but frozen in time because otherwise various coefficients below would need to be updated when it changes
		return 17 / g.get("numGames");
	}

	let numGamesCurrent = 0;
	for (const numGames of g.get("numGamesPlayoffSeries")) {
		numGamesCurrent += Math.ceil((numGames * 3) / 4);
	}
	let numGamesDefault = 0;
	// defaultGameAttributes.numGamesPlayoffSeries, but frozen in time because otherwise various coefficients below would need to be updated when it changes
	for (const numGames of [1, 1, 1, 1]) {
		numGamesDefault += Math.ceil((numGames * 3) / 4);
	}
	return numGamesDefault / numGamesCurrent;
};

type TeamRows = {
	t: Team;
	teamSeasons: TeamSeason[];
	teamSeason: TeamSeason;
	teamStats: TeamStatsWithoutKey;
};

// 5% bonus for easy, 5% penalty for hard, 20% penalty for insane
const getFudgeFactor = (tid: number) =>
	g.get("userTids").includes(tid)
		? clamp(1 - 0.2 * g.get("difficulty"), 0.1, Infinity)
		: 1;

const recordRevenues = (
	teamSeason: TeamSeason,
	revenues: Pick<
		Finances,
		"merchRevenue" | "sponsorRevenue" | "nationalTvRevenue" | "localTvRevenue"
	> & { ticketRevenue: number },
) => {
	teamSeason.revenues.merch += revenues.merchRevenue;
	teamSeason.revenues.sponsor += revenues.sponsorRevenue;
	teamSeason.revenues.nationalTv += revenues.nationalTvRevenue;
	teamSeason.revenues.localTv += revenues.localTvRevenue;
	teamSeason.revenues.ticket += revenues.ticketRevenue;
};

// Non-zero expenses only in playoffs
const recordExpenses = (
	teamSeason: TeamSeason,
	t: Team,
	finances: Finances,
) => {
	if (g.get("phase") === PHASE.PLAYOFFS) {
		return;
	}

	teamSeason.expenses.salary += finances.salaryPaid;
	teamSeason.expenses.scouting += finances.scoutingPaid;
	teamSeason.expenses.coaching += finances.coachingPaid;
	teamSeason.expenses.health += finances.healthPaid;
	teamSeason.expenses.facilities += finances.facilitiesPaid;

	teamSeason.expenseLevels.scouting += t.budget.scouting;
	teamSeason.expenseLevels.coaching += t.budget.coaching;
	teamSeason.expenseLevels.health += t.budget.health;
	teamSeason.expenseLevels.facilities += t.budget.facilities;
};

const scaleRevenues = (
	finances: Finances,
	ticketRevenue: number,
	factor: number,
) => ({
	merchRevenue: finances.merchRevenue * factor,
	sponsorRevenue: finances.sponsorRevenue * factor,
	nationalTvRevenue: finances.nationalTvRevenue * factor,
	localTvRevenue: finances.localTvRevenue * factor,
	ticketRevenue: ticketRevenue * factor,
});

const sumRevenues = (revenues: ReturnType<typeof scaleRevenues>) =>
	revenues.merchRevenue +
	revenues.sponsorRevenue +
	revenues.nationalTvRevenue +
	revenues.localTvRevenue +
	revenues.ticketRevenue;

const sumExpenses = (finances: Finances) =>
	finances.salaryPaid +
	finances.scoutingPaid +
	finances.coachingPaid +
	finances.healthPaid +
	finances.facilitiesPaid;

const recordHomeAttendance = (teamSeason: TeamSeason, attendance: number) => {
	// Only home team gets attendance...
	teamSeason.att += attendance; // This is only used for attendance tracking

	// See also team.js and teamFinances.js
	teamSeason.gpHome += 1;
};

const recordFinances = (
	{ t, teamSeason }: TeamRows,
	tid: number,
	t1: TeamIndex,
	finances: Finances,
	state: Attendance,
) => {
	// This doesn't really make sense
	const ticketRevenue = (state.adjustedTicketPrice * state.attendance) / 1000; // [thousands of dollars]
	const factor = getFudgeFactor(tid) * getSeasonLengthFactor();
	const revenues = scaleRevenues(finances, ticketRevenue, factor);
	teamSeason.cash += sumRevenues(revenues) - sumExpenses(finances);

	if (t1 === 0) {
		recordHomeAttendance(teamSeason, state.attendance);
	}

	recordRevenues(teamSeason, revenues);
	recordExpenses(teamSeason, t, finances);
};

type BoxStats = GameResults["team"][number]["stat"];

const addOwnStat = (
	teamStats: TeamStatsWithoutKey,
	key: string,
	ownStat: BoxStats,
) => {
	teamStats[key] ??= 0;
	const value = ownStat[key]!;

	if (key.endsWith("Lng")) {
		if (value > teamStats[key]!) {
			teamStats[key] = value;
		}
	} else {
		teamStats[key] += value;
	}
};

const addOppStat = (
	teamStats: TeamStatsWithoutKey,
	key: string,
	oppStat: BoxStats,
) => {
	const oppKey = `opp${helpers.upperCaseFirstLetter(key)}`;
	// Deal with upgraded leagues, and some stats that don't have opp versions
	if (!hasOppStat(teamStats, key, oppKey)) {
		return;
	}

	const value = oppStat[key]!;
	if (key.endsWith("Lng")) {
		if (value > teamStats[oppKey]!) {
			teamStats[oppKey] = value;
		}
	} else {
		teamStats[oppKey]! += value;
	}
};

// For historical reasons, "ba" is special in basketball (stored in box score, not in team stats)
const SKIP_BOX_KEYS = new Set(["ptsQtrs", "gp"]);

// Adds the stat line of one side of the box score to the row, and the other side to its opponent versions
const addBoxStats = (
	teamStats: TeamStatsWithoutKey,
	ownStat: BoxStats,
	oppStat: BoxStats,
) => {
	for (const key of Object.keys(ownStat)) {
		if (SKIP_BOX_KEYS.has(key)) {
			continue;
		}

		addOwnStat(teamStats, key, ownStat);

		if (key !== "min") {
			addOppStat(teamStats, key, oppStat);
		}
	}

	teamStats.gp += 1;
};

type OutcomeCount = "won" | "lost" | "otl" | "tied";

// Counts the game overall and in the division, conference, home or away splits
const countOutcome = (
	teamSeason: TeamSeason,
	results: GameResults,
	t1: TeamIndex,
	base: OutcomeCount,
) => {
	teamSeason[base] += 1;
	if (results.team[0].did === results.team[1].did) {
		teamSeason[`${base}Div` as const] += 1;
	}
	if (results.team[0].cid === results.team[1].cid) {
		teamSeason[`${base}Conf` as const] += 1;
	}
	if (t1 === 0) {
		teamSeason[`${base}Home` as const] += 1;
	} else {
		teamSeason[`${base}Away` as const] += 1;
	}
};

const recordWin = (
	teamSeason: TeamSeason,
	results: GameResults,
	t1: TeamIndex,
) => {
	countOutcome(teamSeason, results, t1, "won");
	teamSeason.lastTen.unshift(1);
	teamSeason.streak = teamSeason.streak >= 0 ? teamSeason.streak + 1 : 1;
};

const recordLoss = (
	teamSeason: TeamSeason,
	results: GameResults,
	t1: TeamIndex,
) => {
	const lostOrOtl =
		results.overtimes > 0 && g.get("otl", "current") ? "otl" : "lost";

	countOutcome(teamSeason, results, t1, lostOrOtl);
	teamSeason.lastTen.unshift(lostOrOtl === "lost" ? 0 : "OTL");
	teamSeason.streak = teamSeason.streak <= 0 ? teamSeason.streak - 1 : -1;
};

const recordTie = (
	teamSeason: TeamSeason,
	results: GameResults,
	t1: TeamIndex,
) => {
	countOutcome(teamSeason, results, t1, "tied");
	teamSeason.lastTen.unshift(-1);
	teamSeason.streak = 0;
};

const pickRecorder = (
	winner: number | undefined,
	t1: TeamIndex,
	ties: boolean,
) => {
	if (winner === t1) {
		return recordWin;
	}
	if (winner === (t1 === 1 ? 0 : 1)) {
		return recordLoss;
	}
	return ties ? recordTie : undefined;
};

const recordResult = (
	teamSeason: TeamSeason,
	results: GameResults,
	t1: TeamIndex,
	winner: number | undefined,
	ties: boolean,
) => {
	if (g.get("phase") === PHASE.PLAYOFFS) {
		return;
	}

	if (teamSeason.lastTen.length === 10) {
		teamSeason.lastTen.pop();
	}

	pickRecorder(winner, t1, ties)?.(teamSeason, results, t1);
};

const setOvrStart = async (teamSeason: TeamSeason) => {
	const playersRaw = await idb.cache.players.indexGetAll(
		"playersByTid",
		teamSeason.tid,
	);
	const players = await formatAll(playersRaw, {
		attrs: ["injury", "value"],
		fuzz: true,
		ratings: ["ovr", "pos", "ovrs"],
		season: g.get("season"),
	});
	teamSeason.ovrStart = ovr(players);
};

const getTeamStatsRow = async (tid: number): Promise<TeamStatsWithoutKey> => {
	const playoffs = g.get("phase") === PHASE.PLAYOFFS;
	const teamStats = await idb.cache.teamStats.indexGet(
		"teamStatsByPlayoffsTid",
		[playoffs, tid],
	);
	return teamStats ?? genStatsRow(tid, playoffs);
};

type Attendance = {
	baseAttendance: number;
	adjustedTicketPrice: number;
	attendance: number;
};

const loadTeamRows = async (tid: number): Promise<TeamRows> => {
	const t = await idb.cache.teams.get(tid);
	const teamSeasons = await idb.cache.teamSeasons.indexGetAll(
		"teamSeasonsByTidSeason",
		[
			[tid, g.get("season") - 2],
			[tid, g.get("season")],
		],
	);
	const teamSeason = teamSeasons.at(-1)!;

	const teamStats = await getTeamStatsRow(tid);

	if (!t) {
		throw new Error("Invalid tid");
	}

	return { t, teamSeasons, teamSeason, teamStats };
};

const setHomeBaseAttendance = async (
	state: Attendance,
	{ t, teamSeason, teamSeasons }: TeamRows,
) => {
	const base = await getHomeBaseAttendanceAndPrice(t, teamSeason, teamSeasons);
	state.baseAttendance = base.baseAttendance;
	state.adjustedTicketPrice = base.adjustedTicketPrice;
};

const setHomeAttendance = async (
	state: Attendance,
	{ teamSeason, teamSeasons }: TeamRows,
) => {
	state.attendance = await getActualAttendance({
		baseAttendance: state.baseAttendance,
		randomize: true,
		stadiumCapacity: teamSeason.stadiumCapacity,
		teamSeasons,
		tid: teamSeason.tid,
		adjustedTicketPrice: state.adjustedTicketPrice,
	});
};

// Attendance is decided by the home team, and the away team gets the same numbers
const settleAttendanceAndFinances = async (
	state: Attendance,
	rows: TeamRows,
	t1: TeamIndex,
) => {
	// Attendance - base calculation now, which is used for other revenue estimates. Base on the home team
	if (t1 === 0) {
		await setHomeBaseAttendance(state, rows);
	}
	const finances = await getRegularSeasonFinances(
		rows.t,
		rows.t.tid,
		state.baseAttendance,
	);
	// Attendance: base on home team
	if (t1 === 0) {
		await setHomeAttendance(state, rows);
	}
	return finances;
};

const recordGameOnRows = async (
	{ teamSeason, teamStats }: TeamRows,
	results: GameResults,
	t1: TeamIndex,
	winner: number | undefined,
	ties: boolean,
) => {
	const t2 = t1 === 1 ? 0 : 1;

	addBoxStats(teamStats, results.team[t1].stat, results.team[t2].stat);

	recordResult(teamSeason, results, t1, winner, ties);

	if (teamSeason.ovrStart === undefined) {
		await setOvrStart(teamSeason);
	}
};

const saveTeamRows = async ({ t, teamSeason, teamStats }: TeamRows) => {
	await idb.cache.teams.put(t);
	await idb.cache.teamSeasons.put(teamSeason);
	await idb.cache.teamStats.put(teamStats);
};

const writeTeamSide = async (
	results: GameResults,
	t1: TeamIndex,
	winner: number | undefined,
	ties: boolean,
	state: Attendance,
) => {
	const tid: number = results.team[t1].id;
	const rows = await loadTeamRows(tid);

	const finances = await settleAttendanceAndFinances(state, rows, t1);

	updateHype(rows.teamSeason, rows.teamSeasons);

	recordFinances(rows, tid, t1, finances, state);

	await recordGameOnRows(rows, results, t1, winner, ties);

	await saveTeamRows(rows);
};

const newAttendanceState = (): Attendance => ({
	baseAttendance: 0,
	adjustedTicketPrice: 0,
	attendance: 0,
});

const writeTeamStats = async (results: GameResults) => {
	const allStarGame = isAllStarGame(results.team[0].id, results.team[1].id);

	if (allStarGame) {
		return g.get("defaultStadiumCapacity");
	}

	const state = newAttendanceState();
	const ties = hasTies("current");
	const winner = getWinner([results.team[0].stat, results.team[1].stat]);

	for (const t1 of [0, 1] as const) {
		await writeTeamSide(results, t1, winner, ties, state);
	}

	return state.attendance;
};

export default writeTeamStats;
