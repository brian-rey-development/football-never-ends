import { PHASE, PLAYER } from "../../../../common/constants.ts";
import type { Player } from "../../../../common/types/player.ts";
import type {
	PlayerSeasonType,
	PlayerStatAttr,
} from "../../../../common/types/playerFormat.ts";
import g from "../../../util/g.ts";
import helpers from "../../../util/helpers.ts";
import { processPlayerStats as processPlayerStatsRow } from "../../../util/processPlayerStats.ts";
import { getPlayerStats } from "./statRows.ts";
import {
	filterForCareerStats,
	groupRowsByTeam,
	playoffsValues,
	scaleToFullSeason,
	sumStatsRows,
} from "./statsSum.ts";
import type {
	AbbrevsLookup,
	FormatOutput,
	PlayerFormatOptionsRequired,
	StatsRow,
	StatsRowsSum,
} from "./types.ts";

type PartialStatsRow = Partial<StatsRow>;

// undefined means showNoStats was used with career totals, but this is an individual stat season so idk
type StatsSeason = number | "career" | undefined;

const CAREER_STATS_KEYS = {
	regularSeason: "careerStats",
	playoffs: "careerStatsPlayoffs",
	combined: "careerStatsCombined",
} as const;

const abbrevOfNoTeam = (p: Player, season: StatsSeason) => {
	if (season === g.get("season")) {
		return helpers.getAbbrev(
			p.tid === PLAYER.UNDRAFTED ? PLAYER.UNDRAFTED : PLAYER.FREE_AGENT,
		);
	}
	if (typeof season === "number") {
		return season <= p.draft.year ? "DP" : "FA";
	}
	return "???";
};

const tidOfNoTeam = (p: Player, season: StatsSeason) => {
	if (season === g.get("season")) {
		return p.tid;
	}
	if (typeof season === "number") {
		return season <= p.draft.year ? PLAYER.UNDRAFTED : PLAYER.FREE_AGENT;
	}
	return PLAYER.FREE_AGENT;
};

const abbrevOfTeam = (
	tid: number,
	season: StatsSeason,
	abbrevsCache: AbbrevsLookup | undefined,
) =>
	typeof season === "number"
		? (abbrevsCache?.get(season, tid) ?? "???")
		: helpers.getAbbrev(tid);

// More common stuff between basketball/football could be moved here... abbrev is just special cause it needs to run on the worker
const processPlayerStats = (
	p: Player,
	statSums: PartialStatsRow,
	stats: Readonly<PlayerStatAttr[]>,
	season: StatsSeason,
	abbrevsCache: AbbrevsLookup | undefined,
) => {
	const output = processPlayerStatsRow(statSums, stats, p.born.year);
	const { tid } = statSums;
	if (stats.includes("abbrev")) {
		output.abbrev =
			tid === undefined
				? abbrevOfNoTeam(p, season)
				: abbrevOfTeam(tid, season, abbrevsCache);
	}
	if (stats.includes("tid")) {
		output.tid = tid ?? tidOfNoTeam(p, season);
	}
	return output;
};

const statsRowsFor = (
	input: StatsRow[],
	options: PlayerFormatOptionsRequired,
	season: number | undefined,
) =>
	getPlayerStats(
		input,
		{ ...options, season },
		options.mergeStats,
	) as PartialStatsRow[];

// Stats of the previous season are used when there are none for this one or the season is about to start
const needsOldStats = (playerStats: PartialStatsRow[], season: number) =>
	playerStats.length === 0 ||
	(season === g.get("season") && g.get("phase") === PHASE.PRESEASON);

const selectStats = (
	input: StatsRow[],
	options: PlayerFormatOptionsRequired,
) => {
	const { season, oldStats } = options;
	const playerStats = statsRowsFor(input, options, season);
	if (
		!oldStats ||
		season === undefined ||
		!needsOldStats(playerStats, season)
	) {
		return playerStats;
	}

	const previous = statsRowsFor(input, options, season - 1);
	return previous.length > 0 ? previous : playerStats;
};

// Based on prior season, otherwise it shows up as 0
const getYearsWithTeam = (
	p: Player,
	season: number,
	tid: number | undefined,
) => {
	const prevStats = p.stats.findLast((row) => !row.playoffs);
	if (prevStats?.season === season - 1 && prevStats.tid === tid) {
		return prevStats.yearsWithTeam + 1;
	}
	return g.get("phase") > PHASE.PLAYOFFS ? 0 : 1;
};

// Player is on a team but has not played with them yet (like this is the offseason before their first season with team) - override blank jersey number
const rowWithNoStats = (
	p: Player,
	{ season, tid, stats }: PlayerFormatOptionsRequired,
) => {
	if (g.get("season") !== season) {
		return {};
	}

	const row: PartialStatsRow = { jerseyNumber: helpers.getJerseyNumber(p) };
	if (stats.includes("yearsWithTeam")) {
		row.yearsWithTeam = getYearsWithTeam(p, season, tid);
	}
	return row;
};

const seasonTypesOf = ({
	regularSeason,
	playoffs,
	combined,
}: PlayerFormatOptionsRequired) => {
	const seasonTypes: PlayerSeasonType[] = [];
	if (regularSeason) {
		seasonTypes.push("regularSeason");
	}
	if (playoffs) {
		seasonTypes.push("playoffs");
	}
	if (combined) {
		seasonTypes.push("combined");
	}
	return seasonTypes;
};

type CareerContext = {
	p: Player;
	options: PlayerFormatOptionsRequired;
	abbrevsCache: AbbrevsLookup | undefined;
	allRows: StatsRow[];
	careerStats: StatsRow[];
	output: FormatOutput;
	scaled: Record<string, Record<string, unknown>>;
	byTeam: Record<string, unknown>;
};

const processCareerSum = (ctx: CareerContext, sum: StatsRowsSum) =>
	processPlayerStats(
		ctx.p,
		sum.statSums,
		ctx.options.stats,
		"career",
		undefined,
	);

const careerStatsByTeam = (ctx: CareerContext, seasonType: PlayerSeasonType) =>
	groupRowsByTeam(ctx.allRows, seasonType).map(({ tid, rows }) => {
		const lastSeason = rows.at(-1)!.season;
		const sum = sumStatsRows(rows, playoffsValues[seasonType]);
		return {
			tid,
			abbrev: ctx.abbrevsCache?.get(lastSeason, tid) ?? helpers.getAbbrev(tid),
			numSeasons: new Set(rows.map((row) => row.season)).size,
			stats: processCareerSum(ctx, sum),
		};
	});

const addScaledStats = (
	ctx: CareerContext,
	seasonType: PlayerSeasonType,
	sum: StatsRowsSum,
) => {
	const scaledByKey = Object.entries(ctx.options.careerStatsScaled ?? {});
	for (const [key, scaledOptions] of scaledByKey) {
		const scaledSum = scaleToFullSeason(sum, scaledOptions);
		ctx.scaled[key]![seasonType] = processCareerSum(ctx, scaledSum);
	}
};

const addCareerForSeasonType = (
	ctx: CareerContext,
	seasonType: PlayerSeasonType,
) => {
	const { options, output, byTeam } = ctx;
	const rows = filterForCareerStats(
		ctx.careerStats,
		seasonType,
		options.mergeStats,
	);
	const sum = sumStatsRows(rows, playoffsValues[seasonType]);
	output[CAREER_STATS_KEYS[seasonType]] = processCareerSum(ctx, sum);
	addScaledStats(ctx, seasonType, sum);

	if (options.careerStatsByTeam) {
		byTeam[seasonType] = careerStatsByTeam(ctx, seasonType);
	}
};

const prepareCareerOutputs = ({
	options,
	output,
	scaled,
	byTeam,
}: CareerContext) => {
	for (const key of Object.keys(options.careerStatsScaled ?? {})) {
		scaled[key] = {};
	}
	if (options.careerStatsScaled !== undefined) {
		output.careerStatsScaled = scaled;
	}
	if (options.careerStatsByTeam) {
		output.careerStatsByTeam = byTeam;
	}
};

type CareerInput = Pick<
	CareerContext,
	"p" | "options" | "abbrevsCache" | "output" | "careerStats"
>;

const createCareerContext = (
	input: CareerInput,
	allRows: StatsRow[],
): CareerContext => ({
	...input,
	allRows,
	scaled: {},
	byTeam: {},
});

const addCareerStats = (ctx: CareerContext) => {
	prepareCareerOutputs(ctx);
	for (const seasonType of seasonTypesOf(ctx.options)) {
		addCareerForSeasonType(ctx, seasonType);
	}
};

const processRows = (
	p: Player,
	options: PlayerFormatOptionsRequired,
	playerStatsInput: StatsRow[],
	abbrevsCache: AbbrevsLookup | undefined,
) => {
	const { season, stats } = options;
	const playerStats = selectStats(playerStatsInput, options);
	if (playerStats.length === 0 && options.showNoStats) {
		playerStats.push(rowWithNoStats(p, options));
	}
	const processed = playerStats.map((ps) =>
		processPlayerStats(p, ps, stats, ps.season ?? season, abbrevsCache),
	);
	return { playerStats, processed };
};

/** Fills in output.stats, and the career stats when there is no season. */
export const processStats = (
	output: FormatOutput,
	p: Player,
	playerStatsInput: StatsRow[],
	options: PlayerFormatOptionsRequired,
	abbrevsCache: AbbrevsLookup | undefined,
) => {
	const rows = processRows(p, options, playerStatsInput, abbrevsCache);
	const { season, singleSeasonType } = options;
	// Take last value, because unless mergeStats is enabled there could be multiple
	output.stats =
		season !== undefined && singleSeasonType
			? rows.processed.at(-1)
			: rows.processed;
	if (season === undefined) {
		const careerStats = rows.playerStats as StatsRow[];
		const input = { p, options, abbrevsCache, output, careerStats };
		addCareerStats(createCareerContext(input, playerStatsInput));
	}
};
