import { PHASE } from "../../../../common/constants.ts";
import type { Player } from "../../../../common/types/player.ts";
import g from "../../../util/g.ts";
import { processAttrs } from "./attrs.ts";
import { processRatings } from "./ratings.ts";
import { processStats } from "./stats.ts";
import type {
	AbbrevsLookup,
	FormatOutput,
	PlayerFormatOptionsRequired,
	StatsRow,
} from "./types.ts";

const inRange = (
	row: { season: number },
	seasonRange: [number, number] | undefined,
) =>
	seasonRange === undefined ||
	(row.season >= seasonRange[0] && row.season <= seasonRange[1]);

const hasRatingsSeason = (rows: Player["ratings"][number][], season: number) =>
	rows.some(
		(r) =>
			r.season === season ||
			(r.season === season + 1 && g.get("phase") > PHASE.DRAFT),
	);

// Need this to be true for season === undefined (careerStats) so processPlayerStats will fill in 0 if there is no data
const keepsWithNoStats = (p: Player, options: PlayerFormatOptionsRequired) => {
	const { season, showRookies, showNoStats } = options;
	return (
		season === undefined ||
		(showRookies &&
			p.draft.year >= g.get("season") &&
			season === g.get("season")) ||
		(showNoStats && season > p.draft.year)
	);
};

type Context = {
	p: Player;
	options: PlayerFormatOptionsRequired;
	abbrevsCache: AbbrevsLookup | undefined;
	playerRatings: Player["ratings"][number][];
};

// Returns false when the player is filtered out, which happens when filterStats finds nothing (either stats that season, or options overriding that check)
const addStats = (
	output: FormatOutput,
	{ p, options, abbrevsCache }: Context,
) => {
	const keepWithNoStats = keepsWithNoStats(p, options);
	if (options.stats.length === 0 && !keepWithNoStats) {
		return true;
	}

	const playerStats = p.stats.filter((r) => inRange(r, options.seasonRange));
	processStats(output, p, playerStats as StatsRow[], options, abbrevsCache);
	return output.stats !== undefined || keepWithNoStats;
};

// processRatings must be after processStats for abbrev hack. Returns false when the player is filtered out.
const addRatings = (
	output: FormatOutput,
	{ p, options, abbrevsCache, playerRatings }: Context,
) => {
	if (options.ratings.length === 0) {
		return true;
	}

	processRatings(output, p, playerRatings, options, abbrevsCache);

	// This should be mostly redundant with hasRatingsSeason. The length check is for seasonRange where all seasons are filtered out
	const processed = output.ratings;
	return !(
		processed === undefined ||
		(Array.isArray(processed) && processed.length === 0)
	);
};

const isMissingRatingsSeason = (
	{ ratings, season, showRetired }: PlayerFormatOptionsRequired,
	playerRatings: Context["playerRatings"],
) =>
	ratings.length > 0 &&
	season !== undefined &&
	!hasRatingsSeason(playerRatings, season) &&
	!showRetired;

const selectRatings = (p: Player, options: PlayerFormatOptionsRequired) => {
	const rows = p.ratings.filter((r) => inRange(r, options.seasonRange));
	return rows.length === 0 || isMissingRatingsSeason(options, rows)
		? undefined
		: rows;
};

/** Formats one player for the options, or returns undefined when the options filter the player out. */
export const processPlayer = (
	p: Player,
	options: PlayerFormatOptionsRequired,
	abbrevsCache: AbbrevsLookup | undefined,
): FormatOutput | undefined => {
	const playerRatings = selectRatings(p, options);
	if (!playerRatings) {
		return;
	}
	const output: FormatOutput = {};
	const ctx = { p, options, abbrevsCache, playerRatings };
	if (!addStats(output, ctx) || !addRatings(output, ctx)) {
		return;
	}
	if (options.attrs.length > 0) {
		processAttrs(output, p, options, abbrevsCache);
	}
	return output;
};
