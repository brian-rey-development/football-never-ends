import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import type {
	Team,
	TeamAttr,
	TeamFiltered,
	TeamSeasonAttr,
	TeamSeasonWithoutKey,
	TeamStatAttr,
	TeamStatType,
	TeamStats,
} from "../../../common/types/team.ts";
import { DEFAULT_POINTS_FORMULA } from "../../../common/constants.ts";
import { orderBy } from "../../../common/utils.ts";
import evaluatePointsFormula from "./evaluatePointsFormula.ts";
import genSeasonRow from "./genSeasonRow.ts";
import getPayroll from "./getPayroll.ts";
import teamProcessStats from "./processStats.ts";
import ptsMax from "./ptsMax.ts";
import ptsPct from "./ptsPct.ts";

type LooseOutput = Record<string, unknown>;

const processAttrs = (
	output: LooseOutput,
	t: Team,
	attrs: Readonly<TeamAttr[]>,
) => {
	for (const attr of attrs) {
		if (attr === "budget") {
			output.budget = helpers.deepCopy(t.budget);
		} else {
			output[attr] = t[attr];
		}
	}
};

const MILLIONS = 1000;

type SeasonAttrContext = {
	t: Team;
	ts: TeamSeasonWithoutKey;
	revenue: number;
	expense: number;
};

// 2020-05-02 - these were moved into TeamSeason, but I'm wary of doing an IDB upgrade, so here we are.
const COPY_FROM_TEAM_IF_UNDEFINED = [
	"cid",
	"did",
	"region",
	"name",
	"abbrev",
	"imgURL",
	"colors",
];

const formatLastTen = (lastTen: TeamSeasonWithoutKey["lastTen"]) => {
	const count = (result: (typeof lastTen)[number]) =>
		lastTen.filter((x) => x === result).length;
	const lastTenOTL = count("OTL");
	const lastTenTied = count(-1);
	const otl = lastTenOTL > 0 ? `-${lastTenOTL}` : "";
	const tied = lastTenTied > 0 ? `-${lastTenTied}` : "";
	return `${count(1)}-${count(0)}${otl}${tied}`;
};

// For standings
const formatStreak = (streak: number) => {
	if (streak === 0) {
		return "None";
	}
	if (streak > 0) {
		return `Won ${streak}`;
	}
	if (streak < 0) {
		return `Lost ${Math.abs(streak)}`;
	}
};

type ExpenseItem = "coaching" | "facilities" | "health" | "scouting";

const mapExpenseLevels = (levelOf: (item: ExpenseItem) => number) => ({
	coaching: levelOf("coaching"),
	facilities: levelOf("facilities"),
	health: levelOf("health"),
	scouting: levelOf("scouting"),
});

const getExpenseLevels = (t: Team, ts: TeamSeasonWithoutKey) => {
	if (ts.season === g.get("season")) {
		// For current season, we want the current values, not what we spent this season. That's what we want on League Finances at least, which is the only place this is used for now.
		return mapExpenseLevels((item) => t.budget[item]);
	}

	const gp = helpers.getTeamSeasonGp(ts);
	return mapExpenseLevels((item) =>
		gp > 0 ? Math.round(ts.expenseLevels[item] / gp) : 0,
	);
};

const SEASON_ATTR_FORMULAS = new Map<
	string,
	(context: SeasonAttrContext) => unknown
>([
	["winp", ({ ts }) => helpers.calcWinp(ts)],
	["att", ({ ts }) => (ts.gpHome > 0 ? ts.att / ts.gpHome : 0)],
	["cash", ({ ts }) => ts.cash / MILLIONS],
	["revenue", ({ revenue }) => revenue / MILLIONS],
	["profit", ({ revenue, expense }) => (revenue - expense) / MILLIONS],
	["salaryPaid", ({ ts }) => ts.expenses.salary / MILLIONS],
	["lastTen", ({ ts }) => formatLastTen(ts.lastTen)],
	["streak", ({ ts }) => formatStreak(ts.streak)],
	["pts", ({ ts }) => evaluatePointsFormula(ts, { season: ts.season })],
	["ptsMax", ({ ts }) => ptsMax(ts)],
	["ptsPct", ({ ts }) => ptsPct(ts)],
	[
		"ptsDefault",
		({ ts }) =>
			evaluatePointsFormula(ts, {
				formula: DEFAULT_POINTS_FORMULA,
				season: ts.season,
			}),
	],
	["expenseLevels", ({ t, ts }) => getExpenseLevels(t, ts)],
	["gp", ({ ts }) => ts.won + ts.lost + (ts.tied ?? 0) + (ts.otl ?? 0)],
]);

const getPayrollInMillions = async (t: Team) =>
	(await getPayroll(t.tid)) / MILLIONS;

// Falls back to the stored value. avgAge will be undefined if not cached, in which case will need to be dynamically computed elsewhere
const computeSeasonAttr = async (
	attr: string,
	context: SeasonAttrContext,
	season: number | undefined,
) => {
	const { t, ts } = context;
	const isCurrentSeason = season === g.get("season");
	if (attr === "payroll") {
		return isCurrentSeason ? await getPayrollInMillions(t) : undefined;
	}
	if (attr === "payrollOrSalaryPaid") {
		return isCurrentSeason
			? await getPayrollInMillions(t)
			: ts.expenses.salary / MILLIONS;
	}
	const formula = SEASON_ATTR_FORMULAS.get(attr);
	return formula ? formula(context) : ts[attr as keyof TeamSeasonWithoutKey];
};

const sumValues = (values: Record<string, number>) =>
	Object.values(values).reduce((memo, value) => memo + value, 0);

const processSeasonRow = async (
	context: SeasonAttrContext,
	seasonAttrs: Readonly<TeamSeasonAttr[]>,
	season: number | undefined,
) => {
	const row: Record<string, unknown> = {};
	for (const temp of seasonAttrs) {
		const attr: string = temp;
		row[attr] = await computeSeasonAttr(attr, context, season);

		if (row[attr] === undefined && COPY_FROM_TEAM_IF_UNDEFINED.includes(attr)) {
			row[attr] = context.t[attr as keyof Team];
		}
	}
	return row;
};

const toSeasonAttrContext = (
	t: Team,
	ts: TeamSeasonWithoutKey,
): SeasonAttrContext => ({
	t,
	ts,
	revenue: sumValues(ts.revenues),
	expense: sumValues(ts.expenses),
});

// If a season is requested but not in the database, make a fake season so at least some dummy values are returned
const loadTeamSeasons = async (
	t: Team,
	season: number | undefined,
	addDummySeason: boolean,
): Promise<TeamSeasonWithoutKey[]> => {
	// All seasons if season is undefined, otherwise a single season, from database
	const seasons = await idb.merged.teamSeasons.getAll({ season, tid: t.tid });
	if (season === undefined || seasons.length > 0 || !addDummySeason) {
		return seasons;
	}

	const dummySeason = genSeasonRow(t);
	dummySeason.season = season;
	return [dummySeason];
};

const processSeasonAttrs = async (
	output: LooseOutput,
	t: Team,
	seasonAttrs: Readonly<TeamSeasonAttr[]>,
	addDummySeason: boolean,
	season: number | undefined,
) => {
	const seasons = await loadTeamSeasons(t, season, addDummySeason);
	const rows = [];
	for (const ts of seasons) {
		const context = toSeasonAttrContext(t, ts);
		rows.push(await processSeasonRow(context, seasonAttrs, season));
	}

	output.seasonAttrs = season !== undefined ? rows[0] : rows;
};

// Indexes can't handle playoffs/regularSeason and different ones can come back inconsistently sorted
const filterOrderStats = (
	stats: TeamStats[],
	playoffs: boolean,
	regularSeason: boolean,
): TeamStats[] => {
	const isWanted = (ts: TeamStats) => (ts.playoffs ? playoffs : regularSeason);
	return orderBy(stats.filter(isWanted), ["season", "playoffs", "rid"]);
};

type StatsOptions = {
	playoffs: boolean;
	regularSeason: boolean;
	addDummySeason: boolean;
	showNoStats: boolean;
	season?: number;
};

// Handles playoffs/regularSeason, and returns a single row when only one season of one kind is asked for
const processStats = async (
	t: Team,
	stats: Readonly<TeamStatAttr[]>,
	options: StatsOptions,
) => {
	const { playoffs, regularSeason, season } = options;
	const allStats = await idb.merged.teamStats.getAll({ tid: t.tid, season });
	const teamStats: Partial<TeamStats>[] = [
		...filterOrderStats(allStats, playoffs, regularSeason),
	];
	const keepsEmpty = options.addDummySeason || options.showNoStats;
	if (teamStats.length === 0 && keepsEmpty) {
		teamStats.push({});
	}

	const rows = teamStats.map((ts) => teamProcessStats(ts, stats, playoffs));
	const isSingleSeason = season !== undefined && playoffs !== regularSeason;
	return isSingleSeason ? rows[0] : rows;
};

type ProcessTeamOptions<
	Attrs extends Readonly<TeamAttr[]> | undefined,
	SeasonAttrs extends Readonly<TeamSeasonAttr[]> | undefined,
	StatAttrs extends Readonly<TeamStatAttr[]> | undefined,
	Season extends number | undefined,
> = {
	season?: Season;
	attrs?: Attrs;
	seasonAttrs?: SeasonAttrs;
	stats?: StatAttrs;
	playoffs: boolean;
	regularSeason: boolean;
	statType: TeamStatType;
	addDummySeason: boolean;
	showNoStats: boolean;
};

type LooseOptions = ProcessTeamOptions<
	Readonly<TeamAttr[]> | undefined,
	Readonly<TeamSeasonAttr[]> | undefined,
	Readonly<TeamStatAttr[]> | undefined,
	number | undefined
>;

const processTeamLoose = async (t: Team, options: LooseOptions) => {
	const { attrs, seasonAttrs, stats } = options;
	const output: LooseOutput = {};

	if (attrs) {
		processAttrs(output, t, attrs);
	}
	if (seasonAttrs) {
		const { addDummySeason, season } = options;
		await processSeasonAttrs(output, t, seasonAttrs, addDummySeason, season);
	}
	if (stats) {
		output.stats = await processStats(t, stats, options);
	}

	const missing =
		(seasonAttrs && output.seasonAttrs === undefined) ||
		(stats && output.stats === undefined);
	return missing ? undefined : output;
};

const processTeam = async <
	Attrs extends Readonly<TeamAttr[]> | undefined,
	SeasonAttrs extends Readonly<TeamSeasonAttr[]> | undefined,
	StatAttrs extends Readonly<TeamStatAttr[]> | undefined,
	Season extends number | undefined,
>(
	t: Team,
	options: ProcessTeamOptions<Attrs, SeasonAttrs, StatAttrs, Season>,
) =>
	(await processTeamLoose(t, options)) as
		| TeamFiltered<Attrs, SeasonAttrs, StatAttrs, Season>
		| undefined;

type GetFormattedAllOptions<
	Attrs extends Readonly<TeamAttr[]> | undefined,
	SeasonAttrs extends Readonly<TeamSeasonAttr[]> | undefined,
	StatAttrs extends Readonly<TeamStatAttr[]> | undefined,
	Season extends number | undefined,
> = {
	tid?: number;
	season?: Season;
	attrs?: Attrs;
	seasonAttrs?: SeasonAttrs;
	stats?: StatAttrs;
	playoffs?: boolean;
	regularSeason?: boolean;
	statType?: TeamStatType;
	addDummySeason?: boolean;
	active?: boolean;
	showNoStats?: boolean;
};

const withDefaults = <
	Attrs extends Readonly<TeamAttr[]> | undefined,
	SeasonAttrs extends Readonly<TeamSeasonAttr[]> | undefined,
	StatAttrs extends Readonly<TeamStatAttr[]> | undefined,
	Season extends number | undefined,
>(
	params: GetFormattedAllOptions<Attrs, SeasonAttrs, StatAttrs, Season>,
): ProcessTeamOptions<Attrs, SeasonAttrs, StatAttrs, Season> => ({
	...params,
	playoffs: params.playoffs ?? false,
	regularSeason: params.regularSeason ?? true,
	statType: params.statType ?? "perGame",
	addDummySeason: params.addDummySeason ?? false,
	showNoStats: params.showNoStats ?? false,
});

const getAllTeams = async (
	active: boolean | undefined,
	season: number | undefined,
) => {
	const teams = await idb.cache.teams.getAll();
	if (!active) {
		return teams;
	}

	if (season !== undefined && season !== g.get("season")) {
		throw new Error(
			"Don't call getFormattedAll with active=true for any season other than the current season",
		);
	}
	return teams.filter((t) => !t.disabled);
};

const getTeamsToFormat = async (
	tid: number | undefined,
	active: boolean | undefined,
	season: number | undefined,
) => {
	if (tid === undefined) {
		return getAllTeams(active, season);
	}
	const t = await idb.cache.teams.get(tid);
	return t ? [t] : [];
};

/**
 * Retrieve a filtered copy of a team object, or an array of all team objects.
 *
 * This can be used to retrieve information about a certain season, compute average statistics from the raw data, etc.
 *
 * If you request just one season (so, explicitly set season and then only one of playoffs and regularSeason is true), then stats and seasonAttrs will be returned as an object. Otherwise, they will be arrays of objects.
 *
 * @memberOf core.team
 * @param {Object} options Options, as described below.
 * @param {number=} options.tid Team ID. Set this if you want to return only one team object. If undefined, an array of all teams is returned, ordered by tid.
 * @param {number=} options.season Season to retrieve stats/seasonAttrs for. If undefined, all seasons will be returned.
 * @param {Array.<string>=} options.attrs List of team attributes to include in output (e.g. region, abbrev, name, ...).
 * @param {Array.<string>=} options.seasonAttrs List of seasonal team attributes to include in output (e.g. won, lost, payroll, ...).
 * @param {Array.<string=>} options.stats List of team stats to include in output (e.g. fg, orb, ast, blk, ...).
 * @param {boolean=} options.playoffs Boolean representing whether to return playoff stats or not; default is false.
 * @param {boolean=} options.regularSeason Boolean representing whether to return playoff stats or not; default is false.
 * @param {string=} options.statType What type of stats to return, 'perGame' or 'totals' (default is 'perGame).
 * @param {boolean=} options.addDummySeason If season is specified, should we return data for this team if it is missing a TeamStats or TeamSeasons entry?
 * @param {boolean=} options.showNoStats If season is specified, should we return data for this team if it is missing a TeamStats entry, but has a TeamSeason entry? Since TeamStats is now lazily created, this is needed to return anything in preseason or regular season before games are played.
 * @return {Promise.(Object|Array.<Object>)} Filtered team object or array of filtered team objects, depending on the inputs.
 */
export async function getFormattedAll<
	Attrs extends Readonly<TeamAttr[]> | undefined,
	SeasonAttrs extends Readonly<TeamSeasonAttr[]> | undefined,
	StatAttrs extends Readonly<TeamStatAttr[]> | undefined,
	Season extends number | undefined = undefined,
>(
	params: GetFormattedAllOptions<Attrs, SeasonAttrs, StatAttrs, Season> = {},
): Promise<TeamFiltered<Attrs, SeasonAttrs, StatAttrs, Season>[]> {
	const { tid, season, active } = params;
	const options = withDefaults(params);

	const output: TeamFiltered<Attrs, SeasonAttrs, StatAttrs, Season>[] = [];
	for (const t of await getTeamsToFormat(tid, active, season)) {
		const processed = await processTeam(t, options);
		if (processed !== undefined) {
			output.push(processed);
		}
	}
	return output;
}

// Like getFormattedAll, but for a single team. Returns undefined if the team doesn't exist.
type SingleTeamOptions<
	Attrs extends Readonly<TeamAttr[]> | undefined,
	SeasonAttrs extends Readonly<TeamSeasonAttr[]> | undefined,
	StatAttrs extends Readonly<TeamStatAttr[]> | undefined,
	Season extends number | undefined,
> = Omit<
	GetFormattedAllOptions<Attrs, SeasonAttrs, StatAttrs, Season>,
	"tid" | "active" | "showNoStats"
> & { tid: number };

export const getFormatted = async <
	Attrs extends Readonly<TeamAttr[]> | undefined,
	SeasonAttrs extends Readonly<TeamSeasonAttr[]> | undefined,
	StatAttrs extends Readonly<TeamStatAttr[]> | undefined,
	Season extends number | undefined = undefined,
>(
	params: SingleTeamOptions<Attrs, SeasonAttrs, StatAttrs, Season>,
) => {
	const result = await getFormattedAll<Attrs, SeasonAttrs, StatAttrs, Season>(
		params,
	);
	return result[0];
};
