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

export const formatKnownRating = (rating: number | undefined) =>
	rating === undefined ? UNKNOWN_RATING_TEXT : String(Math.round(rating));
