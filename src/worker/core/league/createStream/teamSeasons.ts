import { DEFAULT_LEVEL } from "@fne/football";
import { DEFAULT_STADIUM_CAPACITY } from "../../../../common/constants.ts";
import type {
	Team,
	TeamSeasonWithoutKey,
	TeamStatsWithoutKey,
} from "../../../../common/types/team.ts";
import helpers from "../../../util/helpers.ts";
import g from "../../../util/g.ts";
import {
	nflHypeBySrID,
	nflRetiredNumbers,
} from "../../../../common/nflDefaults.ts";
import genSeasonRow from "../../team/genSeasonRow.ts";
import type { TeamInfo } from "./types.ts";

type BudgetLevels = Pick<
	Team["budget"],
	"coaching" | "facilities" | "health" | "scouting"
>;

// For manually edited league files that leave fields of a team season out. See similar code in team.getFormattedAll
const COPY_FROM_TEAM_IF_UNDEFINED = [
	"cid",
	"did",
	"region",
	"name",
	"abbrev",
	"imgURL",
	"colors",
	"jersey",
	"pop",
	"stadiumCapacity",
] as const;

const DEFAULT_ZERO = [
	"gpHome",
	"att",
	"won",
	"lost",
	"tied",
	"otl",
	"wonHome",
	"lostHome",
	"tiedHome",
	"otlHome",
	"wonAway",
	"lostAway",
	"tiedAway",
	"otlAway",
	"wonDiv",
	"lostDiv",
	"tiedDiv",
	"otlDiv",
	"wonConf",
	"lostConf",
	"tiedConf",
	"otlConf",
	"streak",
	"payrollEndOfSeason",
	"numPlayersTradedAway",
] as const;

const DEFAULT_CASH = 10000;

// Compute historical expense levels, assuming budget was the same as it is now. In theory could come up with a better estimate from expenses, but historical salary cap data is not stored so it wouldn't be perfect, and also who cares
const guessExpenseLevels = (
	teamSeason: TeamSeasonWithoutKey,
	budget: Partial<BudgetLevels> | undefined,
) => {
	const gp = helpers.getTeamSeasonGp({
		// This is needed in case teamSeason is still partial
		won: teamSeason.won ?? 0,
		lost: teamSeason.lost ?? 0,
		tied: teamSeason.tied ?? 0,
		otl: teamSeason.otl ?? 0,
	});
	const level = (key: keyof BudgetLevels) =>
		gp * (budget?.[key] ?? DEFAULT_LEVEL);
	return {
		coaching: level("coaching"),
		facilities: level("facilities"),
		health: level("health"),
		scouting: level("scouting"),
	};
};

const copyFromTeam = (teamSeason: TeamSeasonWithoutKey, t: Team) => {
	for (const key of COPY_FROM_TEAM_IF_UNDEFINED) {
		// A league file can hold null where a value is missing
		const value: unknown = teamSeason[key];
		if (value === undefined || value === null) {
			Object.assign(teamSeason, { [key]: t[key] });
		}
	}
};

const emptyRevenues = () => ({
	luxuryTaxShare: 0,
	merch: 0,
	sponsor: 0,
	ticket: 0,
	nationalTv: 0,
	localTv: 0,
});

const emptyExpenses = () => ({
	salary: 0,
	luxuryTax: 0,
	minTax: 0,
	scouting: 0,
	coaching: 0,
	health: 0,
	facilities: 0,
});

const fillFinances = (teamSeason: TeamSeasonWithoutKey) => {
	teamSeason.cash ??= DEFAULT_CASH;
	teamSeason.ownerMood ??= { wins: 0, playoffs: 0, money: 0 };
	teamSeason.revenues ??= emptyRevenues();
	teamSeason.expenses ??= emptyExpenses();
	teamSeason.expenseLevels ??= {
		scouting: 0,
		coaching: 0,
		health: 0,
		facilities: 0,
	};
};

// Keep these in sync with genSeasonRow
const fillDefaults = (teamSeason: TeamSeasonWithoutKey) => {
	for (const key of DEFAULT_ZERO) {
		teamSeason[key] ??= 0;
	}
	teamSeason.hype ??= Math.random();
	teamSeason.pop ??= 1;
	teamSeason.stadiumCapacity ??= DEFAULT_STADIUM_CAPACITY;
	teamSeason.playoffRoundsWon ??= -1;
	teamSeason.lastTen ??= [];
	fillFinances(teamSeason);
};

const completeTeamSeason = (teamSeason: TeamSeasonWithoutKey, t: Team) => {
	teamSeason.expenseLevels ??= guessExpenseLevels(teamSeason, t.budget);
	copyFromTeam(teamSeason, t);
	fillDefaults(teamSeason);
};

// This used to check for `last.season !== g.get("season")` but that is a false positive when re-activating teams in the offseason such as with an expansion draft
const dropFutureSeasons = (seasons: TeamSeasonWithoutKey[], t: Team) => {
	const last = seasons.at(-1);
	const season = g.get("season");
	const isFuture =
		last !== undefined && (last.season > season || last.season === undefined);
	if (!last || !isFuture || t.disabled) {
		return seasons;
	}

	last.season = season;

	// Remove any past seasons that claim to be from this season or a future season
	return [...seasons.filter((ts) => ts.season < last.season), last];
};

const seasonsFromFile = (seasons: TeamSeasonWithoutKey[], t: Team) => {
	const kept = dropFutureSeasons(seasons, t);
	for (const teamSeason of kept) {
		completeTeamSeason(teamSeason, t);
	}
	return kept;
};

const seasonsForNewTeam = (t: Team, teamInfo: TeamInfo) => {
	if (t.disabled) {
		return [];
	}

	const row = genSeasonRow(t);
	row.hype = nflHypeBySrID(t.srID) ?? row.hype;
	if (!t.retiredJerseyNumbers?.length) {
		t.retiredJerseyNumbers = nflRetiredNumbers(t.srID, row.season);
	}
	row.pop = teamInfo.pop;
	row.stadiumCapacity = teamInfo.stadiumCapacity ?? row.stadiumCapacity;
	return [row];
};

const finalizeSeasonRow = (teamSeason: TeamSeasonWithoutKey, t: Team) => {
	teamSeason.tid = t.tid;

	if (typeof teamSeason.stadiumCapacity !== "number") {
		teamSeason.stadiumCapacity =
			t.stadiumCapacity ?? g.get("defaultStadiumCapacity");
	}

	// If this is specified in a league file, we can ignore it because they should all be in order, and sometimes people manually edit the file and include duplicates
	delete teamSeason.rid;
};

const formatDuplicates = (counts: Map<string, number>) =>
	Array.from(
		counts,
		([key, count]) => `${key}${count > 2 ? ` (${count} times)` : ""}`,
	).join(", ");

// Check for uniqueness of (tid, season) otherwise it's an error when saving to IndexedDB
const assertUniqueSeasons = (teamSeasons: TeamSeasonWithoutKey[]) => {
	const seen = new Set<string>();
	const duplicates = new Map<string, number>();

	for (const { tid, season } of teamSeasons) {
		const key = `${tid}/${season}`;
		if (seen.has(key)) {
			duplicates.set(key, (duplicates.get(key) ?? 1) + 1);
		}
		seen.add(key);
	}

	if (duplicates.size > 0) {
		throw new Error(
			`Duplicate team season entries for the following tid/season combinations: ${formatDuplicates(duplicates)}`,
		);
	}
};

const rowsForTeam = (t: Team, teamInfo: TeamInfo) => {
	const seasons = teamInfo.seasons
		? seasonsFromFile(teamInfo.seasons, t)
		: seasonsForNewTeam(t, teamInfo);
	for (const teamSeason of seasons) {
		finalizeSeasonRow(teamSeason, t);
	}

	const stats = teamInfo.stats ?? [];
	for (const ts of stats) {
		ts.tid = t.tid;
	}
	return { seasons, stats };
};

/** The seasons and stats rows of every team, from the league file when it has them and otherwise as a fresh start. */
export const buildTeamSeasonsAndStats = (
	teams: Team[],
	teamInfos: TeamInfo[],
) => {
	const teamSeasons: TeamSeasonWithoutKey[] = [];
	const teamStats: TeamStatsWithoutKey[] = [];

	for (const [i, t] of teams.entries()) {
		const rows = rowsForTeam(t, teamInfos[i]!);
		teamSeasons.push(...rows.seasons);
		teamStats.push(...rows.stats);
	}

	assertUniqueSeasons(teamSeasons);
	return { teamSeasons, teamStats };
};
