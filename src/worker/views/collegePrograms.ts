import type {
	CollegeSeason,
	CollegeStanding,
	CollegeTeam,
	CollegeTeamSeason,
} from "@fne/college";
import college from "../core/college/index.ts";
import type { SeasonFacts } from "../core/college/index.ts";
import { defineView } from "../util/defineView.ts";
import g from "../util/g.ts";
import { validateSeason } from "../util/processInputs.ts";
import { coachingOf, familyName } from "./collegeHub/shared.ts";
import { TEAM_METRIC, valueOf } from "./footballAnalytics/teamMetrics.ts";
import type { MetricDef } from "@fne/football";

const LAST_SEASONS = 5;

type SeasonLine = { season: number; won: number; lost: number };

type Sums = Readonly<Record<string, number>>;

// Plays were tracked only in games played since advanced stats began, and a total with none of them has no rate to read
export const trackedRate = (
	sums: Sums | undefined,
	def: MetricDef,
): number | undefined =>
	sums && (sums.drb ?? 0) + (sums.rusPly ?? 0) > 0
		? valueOf(def, sums)
		: undefined;

export type ProgramRow = {
	ctid: number;
	abbrev: string;
	name: string;
	conference: string;
	division: string;
	rank: number | undefined;
	won: number;
	lost: number;
	confWon: number;
	confLost: number;
	coach: string;
	coachSince: number;
	scheme: string;
	prestige: number;
	prestigeStars: number;
	prestigeRank: number;
	lastFive: SeasonLine[];
	nationalTitles: number;
	conferenceTitles: number;
	epaPlay: number | undefined;
};

export type ProgramList = {
	enabled: true;
	building: false;
	season: number;
	revealedWeek: number;
	programs: number;
	conferences: string[];
	rows: ProgramRow[];
};

export type ProgramsData =
	| { enabled: false }
	| { enabled: true; building: true; season: number }
	| ProgramList;

export type OpenedCollege = {
	season: number;
	teams: CollegeTeam[];
	doc: CollegeSeason;
};

const unplayed = (season: number): CollegeSeason => ({
	season,
	offseasonStep: 0,
	nextPid: 0,
});

export const blankRecord = (ctid: number): CollegeStanding => ({
	ctid,
	won: 0,
	lost: 0,
	confWon: 0,
	confLost: 0,
	pf: 0,
	pa: 0,
});

export const recordsOf = (doc: CollegeSeason) =>
	new Map((doc.standings ?? []).map((s) => [s.ctid, s]));

export const ranksOf = (doc: CollegeSeason) =>
	new Map((doc.rankings?.at(-1)?.teams ?? []).map((t, i) => [t.ctid, i + 1]));

const PRESTIGE_STEPS = 10;

const roundedPrestige = (prestige: number) =>
	Math.round(prestige * PRESTIGE_STEPS) / PRESTIGE_STEPS;

// The share of programs that reach each star count, counted from the top. Few hold five, as with recruits
const STAR_SHARES: [number, number][] = [
	[5, 0.08],
	[4, 0.25],
	[3, 0.55],
	[2, 0.8],
];
const FEWEST_STARS = 1;

// Prestige is a hidden score that only orders the programs, so it reads as a place among them and not as a number
export const prestigeStars = (rank: number, programs: number) =>
	STAR_SHARES.find(
		([, share]) => rank <= Math.max(1, Math.floor(programs * share)),
	)?.[0] ?? FEWEST_STARS;

export const prestigeRank = (
	team: CollegeTeam,
	teams: readonly CollegeTeam[],
) => 1 + teams.filter((t) => t.prestige > team.prestige).length;

export const titleCounts = (history: readonly CollegeTeamSeason[]) => ({
	nationalTitles: history.filter((line) => line.title === "national").length,
	conferenceTitles: history.filter(
		(line) => line.conferenceTitle || line.title === "conference",
	).length,
});

const lastSeasons = (history: readonly CollegeTeamSeason[]): SeasonLine[] =>
	history
		.slice(-LAST_SEASONS)
		.reverse()
		.map(({ season, won, lost }) => ({ season, won, lost }));

type RowSources = {
	teams: readonly CollegeTeam[];
	records: Map<number, CollegeStanding>;
	ranks: Map<number, number>;
	season: number;
	facts: SeasonFacts | undefined;
};

const rowOf = (
	team: CollegeTeam,
	{ teams, records, ranks, season, facts }: RowSources,
): ProgramRow => {
	const record = records.get(team.ctid) ?? blankRecord(team.ctid);
	const coaching = coachingOf(team, season);
	const place = prestigeRank(team, teams);
	return {
		ctid: team.ctid,
		abbrev: team.abbrev,
		name: team.name,
		conference: team.conference,
		division: team.division,
		rank: ranks.get(team.ctid),
		won: record.won,
		lost: record.lost,
		confWon: record.confWon,
		confLost: record.confLost,
		coach: coaching.coach,
		coachSince: coaching.since,
		scheme: familyName(coaching.family),
		prestige: roundedPrestige(team.prestige),
		prestigeStars: prestigeStars(place, teams.length),
		prestigeRank: place,
		lastFive: lastSeasons(team.history),
		...titleCounts(team.history),
		epaPlay: trackedRate(facts?.teams.get(team.ctid), TEAM_METRIC.epaPlay),
	};
};

const byDefaultOrder = (a: ProgramRow, b: ProgramRow) =>
	(a.rank ?? Infinity) - (b.rank ?? Infinity) ||
	b.prestige - a.prestige ||
	a.name.localeCompare(b.name);

export const shapeProgramRows = (
	teams: readonly CollegeTeam[],
	doc: CollegeSeason,
	facts?: SeasonFacts,
): ProgramRow[] => {
	const sources = {
		teams,
		records: recordsOf(doc),
		ranks: ranksOf(doc),
		season: doc.season,
		facts,
	};
	return teams.map((team) => rowOf(team, sources)).sort(byDefaultOrder);
};

export const shapeProgramList = (
	season: number,
	teams: readonly CollegeTeam[],
	doc: CollegeSeason,
	facts?: SeasonFacts,
): ProgramList => ({
	enabled: true,
	building: false,
	season,
	revealedWeek: doc.revealedWeek ?? 0,
	programs: teams.length,
	conferences: [...new Set(teams.map((t) => t.conference))].sort(),
	rows: shapeProgramRows(teams, doc, facts),
});

// A season with rosters and no document has not played its first week
export const openCollege = async (
	season: number,
): Promise<OpenedCollege | undefined> => {
	const [teams, stored, roster] = await Promise.all([
		college.service.getTeams(),
		college.service.getSeason(season),
		college.service.getRoster(season),
	]);
	const doc = stored ?? (roster ? unplayed(season) : undefined);
	return teams.length === 0 || !doc ? undefined : { season, teams, doc };
};

const loadPrograms = async (): Promise<ProgramsData> => {
	if (!g.get("collegeLeague")) {
		return { enabled: false };
	}
	const season = validateSeason(undefined);
	const opened = await openCollege(season);
	if (!opened) {
		return { enabled: true, building: true, season };
	}
	const facts = await college.seasonFacts(season);
	return shapeProgramList(season, opened.teams, opened.doc, facts);
};

export default defineView({
	id: "collegePrograms",
	load: ({ updateEvents }) =>
		updateEvents.has("firstRun") ||
		updateEvents.has("gameSim") ||
		updateEvents.has("newPhase") ||
		updateEvents.has("collegeWorld")
			? loadPrograms()
			: undefined,
});
