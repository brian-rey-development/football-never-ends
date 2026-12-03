import { clamp, last } from "@fne/kernel";
import type { PlayerRatings } from "@fne/football";
import { exactEstimate, type RatingsEstimate } from "@fne/football/scouting";
import { PHASE, PLAYER } from "../../../../common/constants.ts";
import type { Player } from "../../../../common/types/player.ts";
import g from "../../../util/g.ts";
import helpers from "../../../util/helpers.ts";
import { getTeamEstimate } from "../../scouting/estimate/levels.ts";
import { ratingsAtDraft } from "../ratingsAtDraft.ts";
import type {
	AbbrevsLookup,
	FormatOutput,
	PlayerFormatOptionsRequired,
} from "./types.ts";
import skills from "../skills.ts";

type PlayerRatingsRow = PlayerRatings;
type RatingsOutputRow = Record<string, unknown>;
type RatingsEstimator = (row: PlayerRatingsRow) => RatingsEstimate;

type RowContext = {
	p: Player;
	pr: PlayerRatingsRow;
	est: RatingsEstimate | undefined;
	options: PlayerFormatOptionsRequired;
	output: FormatOutput;
	perspectiveTid: number;
	abbrevsCache: AbbrevsLookup | undefined;
};

type StatsOutputRow = { season?: number; playoffs?: boolean; tid?: number };

const ESTIMATE_UNCERTAINTY_ATTRS = new Set([
	"ovrSd",
	"potSd",
	"ovrRange",
	"potRange",
	"ratingSds",
]);

const field = (row: PlayerRatingsRow, attr: string): unknown =>
	(row as Record<string, unknown>)[attr];

// draft.ovr and draft.pot are stored separately from the first ratings row, so shift them by that row's estimation error
export const estimateDraftRatings = (
	p: Player,
	draft: { ovr: number; pot: number },
	perspectiveTid: number,
) => {
	const row = ratingsAtDraft(p);
	const est = getTeamEstimate(perspectiveTid, p, row, {
		ovrs: false,
		intervals: false,
	});
	return {
		skills: skills({ ...row, ...est.ratings }),
		ovr: Math.round(clamp(draft.ovr + est.ovr - row.ovr, 0, 100)),
		pot: est.potVisible
			? Math.round(clamp(draft.pot + est.pot - row.pot, 0, 100))
			: undefined,
	};
};

const ESTIMATE_FIELDS: Record<string, (est: RatingsEstimate) => unknown> = {
	ovr: (est) => est.ovr,
	pot: (est) => (est.potVisible ? est.pot : undefined),
	ovrs: (est) => est.ovrs,
	pots: (est) => est.pots,
	ratingSds: (est) => est.sds,
	ovrSd: (est) => est.ovrSd,
	potSd: (est) => est.potSd,
	ovrRange: (est) => est.ovrRange,
	potRange: (est) => est.potRange,
};

const getEstimateAttr = (
	est: RatingsEstimate,
	attr: string,
	truth: unknown,
) => {
	if (Object.hasOwn(ESTIMATE_FIELDS, attr)) {
		return ESTIMATE_FIELDS[attr]!(est);
	}
	return Object.hasOwn(est.ratings, attr) ? est.ratings[attr] : truth;
};

const wantsUncertainty = (ratings: Readonly<string[]>) =>
	ratings.some((attr) => ESTIMATE_UNCERTAINTY_ATTRS.has(attr));

const getRatingsEstimator = (
	p: Player,
	{ ratings, fuzz }: PlayerFormatOptionsRequired,
	perspectiveTid: number,
): RatingsEstimator | undefined => {
	if (!fuzz && !wantsUncertainty(ratings)) {
		return;
	}

	const options = {
		ovrs: ratings.includes("ovrs") || ratings.includes("pots"),
		intervals: wantsUncertainty(ratings),
	};
	return (row) =>
		fuzz
			? getTeamEstimate(perspectiveTid, p, row, options)
			: exactEstimate(row);
};

const getEstimatedDelta = (
	p: Player,
	current: RatingsEstimate,
	prevRow: PlayerRatingsRow,
	cat: "ovr" | "pot",
	perspectiveTid: number,
) => {
	if (cat === "pot" && !current.potVisible) {
		return undefined;
	}

	const previous = getTeamEstimate(perspectiveTid, p, prevRow, {
		ovrs: false,
		intervals: false,
	});
	return current[cat] - previous[cat];
};

// Can't just check season alone, because of injury records. So find the last record in playerRatings that matches the season
const lastRowOfSeason = (rows: PlayerRatingsRow[], season: number) => {
	const row = rows.findLast((pr) => pr.season === season);
	return row ? [row] : [];
};

// Show next draft class's prospects, after the current draft has ended
const isNextDraftClassShown = (p: Player, season: number | undefined) =>
	season === g.get("season") &&
	p.draft.year === g.get("season") + 1 &&
	g.get("phase") > PHASE.DRAFT;

// If we're returning all seasons for a specific team, filter ratings to match stats
const rowsWithStatsForTeam = (
	p: Player,
	rows: PlayerRatingsRow[],
	tid: number,
) => {
	const statsSeasons = p.stats
		.filter((ps) => ps.tid === tid)
		.map((ps) => ps.season);
	return rows.filter((pr) => statsSeasons.includes(pr.season));
};

const getSeasonShown = (p: Player, options: PlayerFormatOptionsRequired) =>
	options.showDraftProspectRookieRatings &&
	p.tid === PLAYER.UNDRAFTED &&
	options.season !== undefined
		? p.draft.year
		: options.season;

const selectRatingsRows = (
	p: Player,
	allRows: PlayerRatingsRow[],
	options: PlayerFormatOptionsRequired,
) => {
	const season = getSeasonShown(p, options);
	let rows = allRows;
	if (season === undefined && options.tid !== undefined) {
		rows = rowsWithStatsForTeam(p, rows, options.tid);
	}
	if (season !== undefined) {
		rows = lastRowOfSeason(rows, season);
	}
	if (isNextDraftClassShown(p, season) && rows.length === 0) {
		rows = [{ ...last(p.ratings) }];
	}

	return { rows, season };
};

// Find the last stats entry for that season, and use that to determine the team. Requires tid to be requested from stats (otherwise, need to refactor stats fetching to happen outside of processStats)
const findTidInStats = ({ pr, options, output }: RowContext) => {
	if (!options.stats.includes("tid")) {
		throw new Error(
			'If you request "abbrev" or "tid" from ratings, you must also request "tid", "season", and "playoffs" from stats',
		);
	}

	const statsRows = (
		Array.isArray(output.stats) ? output.stats : [output.stats]
	) as StatsOutputRow[];
	return statsRows
		.filter(
			(ps) =>
				ps.season === pr.season &&
				ps.playoffs === false &&
				ps.tid !== PLAYER.TOT,
		)
		.at(-1)?.tid;
};

const getAbbrevAndTid = (ctx: RowContext) => {
	const { p, pr, abbrevsCache } = ctx;
	const fromStats = findTidInStats(ctx);
	const fromPlayer =
		pr.season === g.get("season") && fromStats === undefined && p.tid >= 0
			? p.tid
			: undefined;

	let abbrev = "";
	if (fromStats !== undefined) {
		abbrev = abbrevsCache?.get(pr.season, fromStats) ?? "???";
	} else if (fromPlayer !== undefined) {
		abbrev = helpers.getAbbrev(fromPlayer);
	}
	return { abbrev, tid: fromStats ?? fromPlayer };
};

// Handle dovr and dpot - if there are previous ratings, calculate the fuzzed difference
const getDelta = (attr: "dovr" | "dpot", ctx: RowContext) => {
	const { p, pr, est, options, perspectiveTid } = ctx;
	const cat = attr === "dovr" ? "ovr" : "pot";

	// Find previous season's final ratings, knowing that both this year and last year could have multiple entries due to injuries
	const prevRow = p.ratings.findLast((row) => row.season < pr.season);
	if (!prevRow) {
		return 0;
	}

	return options.fuzz && est
		? getEstimatedDelta(p, est, prevRow, cat, perspectiveTid)
		: pr[cat] - prevRow[cat];
};

const getSkills = ({ pr, est, options }: RowContext) =>
	options.fuzz && est
		? skills({ ...pr, ...est.ratings })
		: helpers.deepCopy(pr.skills);

const getRatingValue = (attr: string, ctx: RowContext): unknown => {
	const { p, pr, est, options } = ctx;
	switch (attr) {
		case "skills":
			return getSkills(ctx);
		case "dovr":
		case "dpot":
			return getDelta(attr, ctx);
		case "age":
			return pr.season - p.born.year;
		case "abbrev":
			return getAbbrevAndTid(ctx).abbrev;
		case "tid":
			return getAbbrevAndTid(ctx).tid;
		default:
			return est && (options.fuzz || ESTIMATE_UNCERTAINTY_ATTRS.has(attr))
				? getEstimateAttr(est, attr, field(pr, attr))
				: field(pr, attr);
	}
};

const formatRatingsRow = (ctx: RowContext): RatingsOutputRow =>
	Object.fromEntries(
		ctx.options.ratings.map((attr) => [attr, getRatingValue(attr, ctx)]),
	);

const emptyRatingValue = (p: Player, attr: string, season: number) => {
	switch (attr) {
		case "skills":
			return [];
		case "age":
			return season - p.born.year;
		case "pos":
			return last(p.ratings).pos;
		case "abbrev":
			return "";
		default:
			return 0;
	}
};

// A player with no ratings for the season, like a retired player on the watch list
const emptyRatingsRow = (
	p: Player,
	ratings: Readonly<string[]>,
	season: number,
): RatingsOutputRow =>
	Object.fromEntries(
		ratings.map((attr) => [attr, emptyRatingValue(p, attr, season)]),
	);

const lastRowOrEmpty = (
	formatted: RatingsOutputRow[],
	p: Player,
	options: PlayerFormatOptionsRequired,
	season: number,
) =>
	formatted.at(-1) ??
	(options.showRetired
		? emptyRatingsRow(p, options.ratings, season)
		: undefined);

/** Fills in output.ratings, which is a list of rows, or the one row of the season asked for. */
export const processRatings = (
	output: FormatOutput,
	p: Player,
	playerRatingsInput: PlayerRatingsRow[],
	options: PlayerFormatOptionsRequired,
	abbrevsCache: AbbrevsLookup | undefined,
) => {
	const perspectiveTid = options.perspectiveTid ?? g.get("userTid");
	const { rows, season } = selectRatingsRows(p, playerRatingsInput, options);
	const estimate = getRatingsEstimator(p, options, perspectiveTid);
	const ctx = { p, options, output, perspectiveTid, abbrevsCache };

	const formatted = rows.map((pr) =>
		formatRatingsRow({ ...ctx, pr, est: estimate?.(pr) }),
	);
	output.ratings =
		season === undefined
			? formatted
			: lastRowOrEmpty(formatted, p, options, season);
};
