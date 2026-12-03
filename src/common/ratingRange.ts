// Below this width, a 90% interval is not worth showing and the plain estimate is clearer
const RATING_RANGE_MIN_WIDTH = 6;

// Shown for a rating the user's team can't see yet. The worker sends undefined for it, which today only happens for pot and potRange of players with no scouting report.
export const UNKNOWN_RATING_TEXT = "?";

export const formatRatingRange = (
	estimate: number | undefined,
	range: readonly [number, number] | undefined,
) => {
	if (estimate === undefined || range === undefined) {
		return UNKNOWN_RATING_TEXT;
	}

	const [low, high] = range;
	if (high - low < RATING_RANGE_MIN_WIDTH) {
		return String(estimate);
	}

	return `${low}-${high}`;
};

// Keeps sorting on the estimate while the cell shows the range. An unknown rating has no sort value, so a table sorted high to low lists it after every known one.
export const ratingRangeCell = (
	estimate: number | undefined,
	range: readonly [number, number] | undefined,
) => ({
	value: formatRatingRange(estimate, range),
	sortValue: estimate,
	searchValue: estimate,
});

export const formatKnownRating = (rating: number | undefined) =>
	rating === undefined ? UNKNOWN_RATING_TEXT : String(Math.round(rating));

// For plain table cells. Known ratings stay numbers so they sort and search as before.
export const knownRatingCell = (rating: number | undefined) =>
	rating === undefined
		? {
				value: UNKNOWN_RATING_TEXT,
				sortValue: undefined,
				searchValue: undefined,
			}
		: rating;

export type ScoutedRatings = {
	ovr: number;
	pot?: number;
	ovrRange?: readonly [number, number];
	potRange?: readonly [number, number];
};

// Football's worker sends the scouts' interval with each estimate, other sports keep the plain estimate
export const scoutedOvrCell = (ratings: ScoutedRatings) =>
	ratings.ovrRange
		? ratingRangeCell(ratings.ovr, ratings.ovrRange)
		: ratings.ovr;

export const scoutedPotCell = (ratings: ScoutedRatings) =>
	ratingRangeCell(ratings.pot, ratings.potRange);
