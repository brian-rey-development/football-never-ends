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
