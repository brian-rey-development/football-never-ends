import type {
	PlayerFormatOptions,
	PlayerSeasonType,
} from "../../../../common/types/playerFormat.ts";
import type { PlayerFormatOptionsRequired } from "./types.ts";

const seasonTypeFlags = (
	seasonType: PlayerFormatOptions["seasonType"] = "regularSeason",
) => {
	const seasonTypes: Readonly<PlayerSeasonType[]> =
		typeof seasonType === "string" ? [seasonType] : seasonType;

	return {
		playoffs: seasonTypes.includes("playoffs"),
		regularSeason: seasonTypes.includes("regularSeason"),
		combined: seasonTypes.includes("combined"),
		singleSeasonType: typeof seasonType === "string",
	};
};

// What to look up and for which seasons and team
const selectionOptions = (input: PlayerFormatOptions) => ({
	season: input.season,
	seasonRange: input.seasonRange,
	tid: input.tid,
	attrs: input.attrs ?? [],
	ratings: input.ratings ?? [],
	stats: input.stats ?? [],
	...seasonTypeFlags(input.seasonType),
});

// How to treat players and rows that are missing something
const behaviorOptions = (input: PlayerFormatOptions) => ({
	showNoStats: input.showNoStats ?? false,
	showRookies: input.showRookies ?? false,
	showDraftProspectRookieRatings: input.showDraftProspectRookieRatings ?? false,
	showRetired: input.showRetired ?? false,
	fuzz: input.fuzz ?? false,
	perspectiveTid: input.perspectiveTid,
	oldStats: input.oldStats ?? false,
	mergeStats: input.mergeStats ?? "none",
	careerStatsByTeam: input.careerStatsByTeam ?? false,
	careerStatsScaled: input.careerStatsScaled,
});

// Fills in defaults and converts seasonType into the playoffs/regularSeason/combined flags
export const normalizeOptions = (
	input: PlayerFormatOptions,
): PlayerFormatOptionsRequired => {
	if (input.mergeStats === "totAndTeams" && input.season !== undefined) {
		throw new Error(
			"mergeStats totAndTeams is not supported for individual seasons",
		);
	}

	return { ...selectionOptions(input), ...behaviorOptions(input) };
};

// Which abbrevs formatting needs to look up from team seasons
export const getAbbrevsNeeded = ({
	attrs,
	ratings,
	stats,
}: PlayerFormatOptionsRequired) => {
	const draftAbbrev = attrs.includes("draftAbbrev");
	const latestTransaction = attrs.includes("latestTransaction");
	const salaries = attrs.includes("salaries");

	// Ratings uses the tid from stats, so have ratings and stats both trigger a stats check
	const stats2 = ratings.includes("abbrev") || stats.includes("abbrev");

	return {
		any: draftAbbrev || latestTransaction || salaries || stats2,
		draftAbbrev,
		latestTransaction,
		salaries,
		stats: stats2,
	};
};
