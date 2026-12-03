import type { OwnerMood } from "../../../../common/types/messages.ts";
import type {
	OwnerObjective,
	OwnerPlan,
} from "../../../../common/executiveTypes.ts";
import type { TeamSeason } from "../../../../common/types/team.ts";
import {
	getContractExp,
	getCurrentContract,
} from "../../../../common/contracts.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import local from "../../../util/local.ts";
import { seasonMoodDelta } from "./moodDeltas.ts";
import { getTraitMode } from "../kernel/traitMode.ts";
import { loadStaffContext } from "../kernel/staffContext.ts";
import {
	judgeObjectives,
	metEveryObjective,
	setObjectives,
	type FanFavorite,
	type ObjectiveFacts,
	type SeasonResult,
} from "./objectives.ts";
import { activePlanTerm } from "./plan.ts";
import { youngStartsOf } from "./seasonFacts.ts";
import getPayroll from "../../team/getPayroll.ts";
import ovr from "../../team/ovr.ts";

// The same guards as the owner's mood and letter, so the user's owner moves the mood and writes only where it will be judged
export const ownerWatchesUser = () =>
	!local.autoPlayUntil && !g.get("spectator") && g.get("userTids").length <= 1;

// A player past 32 is near the end of a contract and a career, so the fans' favorite is one the owner can ask to keep
const FAVORITE_MAX_AGE = 32;

const strengthOf = async (tid: number) => {
	const players = await idb.cache.players.indexGetAll("playersByTid", tid);
	return ovr(
		players.map((p) => ({ injury: p.injury, ratings: p.ratings.at(-1)! })),
	);
};

type LeagueRanks = { ranks: ReadonlyMap<number, number>; tids: number[] };

// Every team's rank by roster strength among the active teams, 1 being the strongest, from one pass over the league
const strengthRanks = async (): Promise<LeagueRanks> => {
	const teams = (await idb.cache.teams.getAll()).filter((t) => !t.disabled);
	const strengths = new Map<number, number>();
	for (const t of teams) {
		strengths.set(t.tid, await strengthOf(t.tid));
	}
	const values = [...strengths.values()];
	const ranks = new Map(
		[...strengths].map(([tid, s]) => [
			tid,
			values.filter((v) => v > s).length + 1,
		]),
	);
	return { ranks, tids: teams.map((t) => t.tid) };
};

const teamSeasonOf = (tid: number, season: number) =>
	idb.cache.teamSeasons.indexGet("teamSeasonsByTidSeason", [tid, season]);

export const userTeamSeason = (): Promise<TeamSeason | undefined> =>
	teamSeasonOf(g.get("userTid"), g.get("season"));

// The longest-serving player with the team, the better one when two have served the same, who is young enough and signed past this season to be worth asking to keep
const fanFavoriteOf = async (
	tid: number,
	season: number,
): Promise<FanFavorite | undefined> => {
	const roster = await idb.cache.players.indexGetAll("playersByTid", tid);
	const years = (p: (typeof roster)[number]) =>
		p.stats.findLast((row) => row.tid === tid)?.yearsWithTeam ?? 0;
	const signedPast = (p: (typeof roster)[number]) => {
		const contract = getCurrentContract(p);
		return contract !== undefined && getContractExp(contract) > season;
	};
	const [favorite] = roster
		.filter((p) => season - p.born.year <= FAVORITE_MAX_AGE && signedPast(p))
		.toSorted((a, b) => years(b) - years(a) || b.value - a.value);
	return (
		favorite && {
			pid: favorite.pid,
			name: `${favorite.firstName} ${favorite.lastName}`,
		}
	);
};

// Last season ended with the title or with every goal reached
const raisedTheBar = async (tid: number, season: number) => {
	const last = await teamSeasonOf(tid, season - 1);
	const rounds = g.get("numGamesPlayoffSeries", "current").length;
	return (
		last !== undefined &&
		((rounds > 0 && last.playoffRoundsWon === rounds) ||
			metEveryObjective(last.ownerObjectives ?? []))
	);
};

// An agreed rebuild ran through last season and nothing says it goes on
const rebuildJustEnded = async (tid: number, season: number) => {
	const [now, before] = await Promise.all([
		activePlanTerm(tid, season),
		activePlanTerm(tid, season - 1),
	]);
	return (
		now?.direction !== "rebuild" &&
		before?.direction === "rebuild" &&
		before.through === season - 1
	);
};

const factsFor = async (
	tid: number,
	league: LeagueRanks,
): Promise<ObjectiveFacts> => {
	const season = g.get("season");
	return {
		numGames: g.get("numGames"),
		numTeams: league.tids.length,
		strengthRank: league.ranks.get(tid) ?? league.tids.length,
		numPlayoffRounds: g.get("numGamesPlayoffSeries", "current").length,
		salaryCap: g.get("salaryCap"),
		payroll: await getPayroll(tid),
		budget: g.get("budget"),
		raiseBar: await raisedTheBar(tid, season),
		afterRebuild: await rebuildJustEnded(tid, season),
		fanFavorite: await fanFavoriteOf(tid, season),
	};
};

// At the start of the regular season every owner says what is expected. Only a league where owners act on their traits has objectives, so a neutral league keeps the mood it always had.
export const setUserObjectives = async () => {
	if (getTraitMode() !== "drawn") {
		return;
	}
	const staff = await loadStaffContext();
	const league = await strengthRanks();
	const season = g.get("season");
	for (const tid of league.tids) {
		const row = await teamSeasonOf(tid, season);
		const { owner, ownerTraits } = staff.forTeam(tid);
		if (!owner || !row) {
			continue;
		}
		const plan = (await activePlanTerm(tid, season))?.direction;
		row.ownerObjectives = setObjectives(
			await factsFor(tid, league),
			ownerTraits,
			plan,
		);
		await idb.cache.teamSeasons.put(row);
	}
};

// The payroll the season ended with, which is the one the owner judges
export const seasonPayroll = async (teamSeason: TeamSeason) =>
	teamSeason.payrollEndOfSeason > 0
		? teamSeason.payrollEndOfSeason
		: await getPayroll(teamSeason.tid);

// Profit is in millions of dollars while a season row keeps revenues and expenses in thousands
const profitOf = (row: TeamSeason) => {
	const total = (items: Record<string, number>) =>
		Object.values(items).reduce((sum, amount) => sum + amount, 0);
	return (total(row.revenues) - total(row.expenses)) / 1000;
};

// What a finished season came to in the units the objectives use
export const seasonResultFor = async (
	tid: number,
	season: number,
): Promise<SeasonResult | undefined> => {
	const row = await teamSeasonOf(tid, season);
	if (!row) {
		return undefined;
	}
	const roster = await idb.cache.players.indexGetAll("playersByTid", tid);
	return {
		won: row.won,
		playoffRoundsWon: row.playoffRoundsWon,
		payroll: await seasonPayroll(row),
		profit: profitOf(row),
		youngStarts: await youngStartsOf(tid, season),
		keptPids: roster.map((p) => p.pid),
	};
};

// Marks each objective of a season met or missed and keeps the result on the row
const judgeRow = async (row: TeamSeason): Promise<OwnerObjective[]> => {
	if (!row.ownerObjectives?.length) {
		return [];
	}
	const result = await seasonResultFor(row.tid, row.season);
	if (!result) {
		return [];
	}
	row.ownerObjectives = judgeObjectives(row.ownerObjectives, result);
	await idb.cache.teamSeasons.put(row);
	return row.ownerObjectives;
};

// After the playoffs every team's objectives are judged, except the user's, which the user's mood judges because it moves with the result
export const judgeLeagueObjectives = async () => {
	const watched = ownerWatchesUser() ? g.get("userTid") : undefined;
	const teams = (await idb.cache.teams.getAll()).filter((t) => !t.disabled);
	for (const t of teams) {
		const row = await teamSeasonOf(t.tid, g.get("season"));
		if (
			t.tid !== watched &&
			row?.ownerObjectives?.some((o) => o.met === undefined)
		) {
			await judgeRow(row);
		}
	}
};

type SeasonNumbers = { won: number; playoffRoundsWon: number; profit: number };

// The mood the user's season moves, after the objectives are judged. With no objectives it is the old math.
export const userSeasonMood = async (
	teamSeason: TeamSeason,
	season: SeasonNumbers,
): Promise<OwnerMood> => {
	const tid = g.get("userTid");
	const objectives = ownerWatchesUser() ? await judgeRow(teamSeason) : [];
	const owner = (await loadStaffContext()).forTeam(tid).ownerTraits;
	const plan: OwnerPlan | undefined =
		objectives.length > 0
			? (await activePlanTerm(tid, g.get("season")))?.direction
			: undefined;
	return seasonMoodDelta({
		...season,
		numGames: g.get("numGames"),
		numPlayoffRounds: g.get("numGamesPlayoffSeries", "current").length,
		salaryCap: g.get("salaryCap"),
		budget: g.get("budget"),
		objectives,
		owner,
		plan,
	});
};
