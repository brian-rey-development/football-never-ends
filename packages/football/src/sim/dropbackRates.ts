// Rates that depend on the dropback itself. Fitted against nflverse 2023-2025, see tuning.ts.

// Scramble probability per dropback is a saturating curve of the QB's ovrs.RB.
// nflverse QBs with 200+ dropbacks scramble on 5.2% of dropbacks on average (SD 3.0, 10th to 90th percentile 1.2% to 8.9%, most mobile 15.7%).
// Generated QBs have ovrs.RB from 0 to 49 (median 18, 90th percentile 33), so the curve is close to linear there and flattens before the cap.
export const SCRAMBLE_CAP = 0.205;
export const SCRAMBLE_TAU = 55;
export const SCRAMBLE_ONSET = 3;

export const scrambleProbability = (qbOvrRB: number) => {
	const rating = Number.isFinite(qbOvrRB)
		? Math.max(0, qbOvrRB - SCRAMBLE_ONSET)
		: 0;
	return SCRAMBLE_CAP * (1 - Math.exp(-rating / SCRAMBLE_TAU));
};

// The original sack formula gave 7.2% of dropbacks against 5.8% in the NFL.
export const SACK_NFL_SCALE = 0.8;

// Chance that a dropback is checked for a QB fumble before the throw. The original 0.75 gave 1.1% aborted dropbacks against 0.8% in the NFL.
export const DROPBACK_FUMBLE_CHANCE = 0.55;

// Scramble yardage keeps the shape of the original formula, a truncated normal around a mean set by the runner, the blockers and the run defense, with a 1% chance of a long run added on top. These constants name its literals and were not refitted, the bench checks the result through yards per scramble and the explosive run rate.
export const SCRAMBLE_MEAN_YARDS_AT_PAR = 5.25;
export const SCRAMBLE_MIN_YARDS = -5;
export const SCRAMBLE_MAX_YARDS = 15;
export const SCRAMBLE_SPREAD_YARDS = 6;
export const SCRAMBLE_BREAKAWAY_CHANCE = 0.01;
export const SCRAMBLE_MAX_BREAKAWAY_EXTRA = 109;
export const SCRAMBLE_MAX_LOSS_RECOVERY = 5;

export const scrambleMeanYards = (
	rushing: number,
	runBlocking: number,
	runStopping: number,
) =>
	Math.min(
		Math.max(
			(SCRAMBLE_MEAN_YARDS_AT_PAR * (rushing + runBlocking)) / runStopping,
			SCRAMBLE_MIN_YARDS,
		),
		SCRAMBLE_MAX_YARDS,
	);
