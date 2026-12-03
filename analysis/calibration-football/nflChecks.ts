import type { Play } from "./types.ts";

export type SeasonCounts = {
	sack: number;
	qb_scramble: number;
	qb_kneel: number;
	missingYards: number;
	nullifiedSnaps: number;
};

const REGULAR_SEASON_GAMES = 272;
const SACK_RATE_RANGE = { min: 0.03, max: 0.1 };
const MAX_MISSING_YARDS_SHARE = 0.01;
const NULLIFIED_SHARE_RANGE = { min: 0.04, max: 0.1 };

const fail = (season: number, message: string): never => {
	throw new Error(`nflverse ${season}: ${message}`);
};

const assertFlagsPresent = (season: number, counts: SeasonCounts) => {
	for (const flag of ["sack", "qb_scramble", "qb_kneel"] as const) {
		if (counts[flag] === 0) {
			fail(
				season,
				`no rows with ${flag} set, the flag encoding may have changed`,
			);
		}
	}
};

const assertSackRate = (season: number, plays: readonly Play[]) => {
	const dropbacks = plays.filter((p) => p.kind !== "run");
	const sacks = dropbacks.filter((p) => p.kind === "sack").length;
	const rate = sacks / Math.max(dropbacks.length, 1);
	if (rate < SACK_RATE_RANGE.min || rate > SACK_RATE_RANGE.max) {
		fail(season, `implausible sack rate ${(rate * 100).toFixed(1)}%`);
	}
};

const assertFewMissingYards = (
	season: number,
	plays: readonly Play[],
	counts: SeasonCounts,
) => {
	if (counts.missingYards > MAX_MISSING_YARDS_SHARE * plays.length) {
		fail(season, `${counts.missingYards} plays have no yards_gained`);
	}
};

const assertNullifiedShare = (
	season: number,
	plays: readonly Play[],
	counts: SeasonCounts,
) => {
	const share = counts.nullifiedSnaps / (counts.nullifiedSnaps + plays.length);
	if (share < NULLIFIED_SHARE_RANGE.min || share > NULLIFIED_SHARE_RANGE.max) {
		fail(
			season,
			`${(share * 100).toFixed(1)}% of scrimmage snaps are nullified by a penalty, the penalty rows may be parsed differently`,
		);
	}
};

export const assertPlausible = (
	season: number,
	games: number,
	plays: readonly Play[],
	counts: SeasonCounts,
) => {
	if (games < REGULAR_SEASON_GAMES) {
		fail(
			season,
			`has ${games} games, a full season has ${REGULAR_SEASON_GAMES}`,
		);
	}
	assertFlagsPresent(season, counts);
	assertSackRate(season, plays);
	assertFewMissingYards(season, plays, counts);
	assertNullifiedShare(season, plays, counts);
};
