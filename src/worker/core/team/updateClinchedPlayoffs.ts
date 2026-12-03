import { idb } from "../../db/idb.ts";
import type { TeamSeason, TeamStats } from "../../../common/types/team.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type { ByConf } from "../../../common/types/playoffs.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import logEvent from "../../util/logEvent.ts";
import {
	genPlayoffSeriesFromTeams,
	getTidPlayIns,
	InvalidPlayoffSettingsError,
} from "../season/genPlayoffSeries.ts";
import { getHypotheticalTeam } from "./getHypotheticalTeam.ts";
import { getGamesLeftSchedule } from "../season/getGamesLeftSchedule.ts";
import { getPlayoffsByConf as seasonGetPlayoffsByConf } from "../season/getPlayoffsByConf.ts";

type ClinchedPlayoffs = TeamSeason["clinchedPlayoffs"];

type BracketResult = Awaited<ReturnType<typeof genPlayoffSeriesFromTeams>>;

type CaseContext = {
	teamSeasons: TeamSeason[];
	teamStats: Map<number, TeamStats>;
	usePts: boolean;
	getGamesLeft: (tid: number) => number;
	skipTiebreakers: boolean;
};

const WORST_CASE = false;
const BEST_CASE = true;

// In the best case t wins all their remaining games and everybody else loses all of theirs, and the worst case is the reverse. The 0.1 extra is to simulate t winning (best case) or losing (worst case) all tie breakers.
const getCases = (context: CaseContext, t: TeamSeason, bestCase: boolean) =>
	context.teamSeasons.map((t2) => {
		const gamesLeft = context.getGamesLeft(t2.tid);
		const isT = t2.tid === t.tid;

		// Even with gamesLeft 0, we still need this with skipTiebreakers because otherwise it will be overconfident despite knowing nothing about tiebreakers
		const applyGamesLeft = gamesLeft > 0 || context.skipTiebreakers;
		const amount = applyGamesLeft ? gamesLeft + (isT ? 0.1 : 0) : 0;
		const winsAll = isT === bestCase;

		return getHypotheticalTeam({
			teamSeason: t2,
			teamStats: context.teamStats.get(t2.tid),
			won: winsAll ? amount : 0,
			lost: winsAll ? 0 : amount,
			usePts: context.usePts,
		});
	});

// w - clinched play-in tournament
// x - clinched playoffs
// y - if byes exist - clinched bye
// z - clinched #1 seed
// o - eliminated
const classifyWorstCase = (
	result: BracketResult,
	tid: number,
): ClinchedPlayoffs => {
	// Play-in dominates any other classification
	if (result.tidPlayIn.includes(tid)) {
		return "w";
	}

	const matchup = result.series[0]!.find((m) => m.home.tid === tid);
	if (matchup?.home.seed === 1) {
		return "z";
	}
	if (matchup && !matchup.away) {
		return "y";
	}
	return result.tidPlayoffs.includes(tid) ? "x" : undefined;
};

const isInBracket = (result: BracketResult, tid: number) =>
	result.tidPlayoffs.includes(tid) || result.tidPlayIn.includes(tid);

const getClinchedStatus = async (
	context: CaseContext,
	t: TeamSeason,
): Promise<ClinchedPlayoffs> => {
	const { skipTiebreakers } = context;
	const worstCases = getCases(context, t, WORST_CASE);
	const result = await genPlayoffSeriesFromTeams(worstCases, {
		skipTiebreakers,
	});
	const clinchedPlayoffs = classifyWorstCase(result, t.tid);
	if (clinchedPlayoffs) {
		return clinchedPlayoffs;
	}

	const bestCases = getCases(context, t, BEST_CASE);
	const bestResult = await genPlayoffSeriesFromTeams(bestCases, {
		skipTiebreakers,
	});
	return isInBracket(bestResult, t.tid) ? undefined : "o";
};

// We can skip tiebreakers because we add an extra 0.1 to the best/worst case win totals. Without skipping tiebreakers, it's way too slow. You could imagine using tiebreakers only on the last few games of the season... but really it doesn't even work. The bestCases check below isn't actually using the schedule, and it doesn't consider all permutations of game outcomes (which technically would be necessary for all possible tiebreakers) - that would be needed.
const makeCaseContext = async (
	teamSeasons: TeamSeason[],
	teamStats: Map<number, TeamStats>,
): Promise<CaseContext> => {
	const gamesLeftByTid = await getGamesLeftSchedule();
	return {
		teamSeasons,
		teamStats,
		usePts: g.get("pointsFormula", "current") !== "",
		getGamesLeft: (tid) => gamesLeftByTid.get(tid) ?? 0,
		skipTiebreakers: true,
	};
};

const getClinchedPlayoffs = async (
	teamSeasons: TeamSeason[],
	teamStats: Map<number, TeamStats>,
) => {
	if (g.get("numGamesPlayoffSeries").length === 0) {
		return teamSeasons.map(() => undefined);
	}

	const context = await makeCaseContext(teamSeasons, teamStats);
	const output: ClinchedPlayoffs[] = [];
	for (const t of teamSeasons) {
		output.push(await getClinchedStatus(context, t));
	}
	return output;
};

type StoredPlayoffSeries = NonNullable<
	Awaited<ReturnType<typeof idb.cache.playoffSeries.get>>
>;

// Teams by how far the first round of the bracket gets them
const getFirstRoundTidGroups = (playoffSeries: StoredPlayoffSeries) => {
	const playoffTids: number[] = [];
	const byeTids: number[] = [];
	const topSeedTids: number[] = [];
	for (const { away, home } of playoffSeries.series[0] ?? []) {
		if (home.seed === 1) {
			topSeedTids.push(home.tid);
		} else if (!away) {
			byeTids.push(home.tid);
		} else {
			playoffTids.push(home.tid);
		}
		if (away && !away.pendingPlayIn) {
			playoffTids.push(away.tid);
		}
	}
	return { playoffTids, byeTids, topSeedTids };
};

type TidGroups = ReturnType<typeof getFirstRoundTidGroups> & {
	playInTids: number[];
};

// w - clinched play-in tournament
// x - clinched playoffs
// y - if byes exist - clinched bye
// z - clinched #1 seed
// o - eliminated
const FINAL_STATUSES = [
	["playInTids", "w"],
	["topSeedTids", "z"],
	["byeTids", "y"],
	["playoffTids", "x"],
] as const;

const getFinalStatus = (tid: number, groups: TidGroups) => {
	const match = FINAL_STATUSES.find(([group]) => groups[group].includes(tid));
	return match ? match[1] : "o";
};

// We already know the playoff matchups, so just use those to derive the final clinched playoffs status. Much faster this way than running getClinchedPlayoffs with tiebreakers!
const getClinchedPlayoffsFinal = async (teamSeasons: TeamSeason[]) => {
	const playoffSeries = await idb.cache.playoffSeries.get(g.get("season"));
	if (!playoffSeries) {
		throw new Error("playoffSeries not found");
	}

	const playInTids = playoffSeries.playIns
		? getTidPlayIns(playoffSeries.playIns)
		: [];
	const groups = { ...getFirstRoundTidGroups(playoffSeries), playInTids };
	return teamSeasons.map(({ tid }) => getFinalStatus(tid, groups));
};

const loadTeamStats = async () => {
	const rows = await idb.cache.teamStats.indexGetAll("teamStatsByPlayoffsTid", [
		[false],
		[false, "Z"],
	]);
	return new Map<number, TeamStats>(rows.map((row) => [row.tid, row]));
};

const loadClinchedPlayoffs = async (
	finalStandings: boolean,
	teamSeasons: TeamSeason[],
) => {
	if (finalStandings) {
		// MUST BE AFTER PLAYOFF SERIES ARE SET!
		return getClinchedPlayoffsFinal(teamSeasons);
	}

	const teamStats = await loadTeamStats();
	try {
		return await getClinchedPlayoffs(teamSeasons, teamStats);
	} catch (error) {
		if (error instanceof InvalidPlayoffSettingsError) {
			// Can't figure out who clinched anything. The user will be told about the invalid settings when the playoffs are supposed to start
			return;
		}
		throw error;
	}
};

const CLINCH_ACTIONS: Record<string, string> = {
	w: "clinched a play-in tournament spot",
	x: "clinched a playoffs spot",
	y: "clinched a first round bye",
	o: "have been eliminated from playoff contention",
};

const lazyPlayoffsByConf = () => {
	let loaded: Promise<ByConf> | undefined;
	return () => (loaded ??= seasonGetPlayoffsByConf(g.get("season")));
};

const getClinchAction = async (
	status: ClinchedPlayoffs,
	getPlayoffsByConf: () => Promise<ByConf>,
) => {
	if (status === "z") {
		return `clinched ${(await getPlayoffsByConf()) ? "a" : "the"} #1 seed`;
	}
	return status ? (CLINCH_ACTIONS[status] ?? "") : "";
};

const logClinch = (ts: TeamSeason, action: string, conditions: Conditions) => {
	const url = helpers.leagueUrl([
		"roster",
		`${ts.abbrev}_${ts.tid}`,
		g.get("season"),
	]);
	logEvent(
		{
			type: "playoffs",
			text: `The <a href="${url}">${ts.name}</a> ${action}.`,
			showNotification: ts.tid === g.get("userTid"),
			tids: [ts.tid],
			score: 10,
		},
		conditions,
	);
};

const applyClinchedStatus = async (
	ts: TeamSeason,
	status: ClinchedPlayoffs,
	getPlayoffsByConf: () => Promise<ByConf>,
	conditions: Conditions,
) => {
	if (status === ts.clinchedPlayoffs) {
		return;
	}
	ts.clinchedPlayoffs = status;
	logClinch(ts, await getClinchAction(status, getPlayoffsByConf), conditions);
	await idb.cache.teamSeasons.put(ts);
};

const updateClinchedPlayoffs = async (
	finalStandings: boolean,
	conditions: Conditions,
) => {
	const teamSeasons = await idb.cache.teamSeasons.indexGetAll(
		"teamSeasonsBySeasonTid",
		[[g.get("season")], [g.get("season"), "Z"]],
	);
	const clinched = await loadClinchedPlayoffs(finalStandings, teamSeasons);
	if (!clinched) {
		return;
	}

	const getPlayoffsByConf = lazyPlayoffsByConf();
	for (const [i, ts] of teamSeasons.entries()) {
		await applyClinchedStatus(ts, clinched[i], getPlayoffsByConf, conditions);
	}
};

export default updateClinchedPlayoffs;
