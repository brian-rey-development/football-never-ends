import type { View } from "@fne/contract";

export type DeathsView = View<"tragicDeaths">;
export type Death = DeathsView["players"][number];

const peakRating = (p: Death) =>
	p.ratings.reduce<Death["ratings"][number] | undefined>(
		(best, row) => (best === undefined || row.ovr > best.ovr ? row : best),
		undefined,
	);

// The scouted range of the best season, which is also what the peak column shows
export const peakBounds = (p: Death) => {
	const peak = peakRating(p);
	return peak && (peak.ovrRange ?? [peak.ovr, peak.ovr]);
};
