import type { PlayerInjury } from "@fne/football";
import type { Range } from "@fne/kernel";
import ovr from "./ovr.ts";

export type ScoutedEntry = {
	injury: PlayerInjury;
	ratings: {
		ovr: number;
		ovrRange?: readonly [number, number] | undefined;
		ovrs?: Record<string, number> | undefined;
		pos: string;
	};
};

type Bound = "lo" | "hi";

const shifted = (entry: ScoutedEntry, bound: Bound | undefined) => {
	const { ovr: est, ovrRange, ovrs = {}, pos } = entry.ratings;
	const [lo, hi] = ovrRange ?? [est, est];
	const shift = bound === "lo" ? lo - est : bound === "hi" ? hi - est : 0;
	return {
		injury: entry.injury,
		ratings: {
			ovr: est + shift,
			pos,
			ovrs: Object.fromEntries(
				Object.entries(ovrs).map(([key, value]) => [key, value + shift]),
			),
		},
	};
};

const ratingWith = (
	entries: readonly ScoutedEntry[],
	moved?: ScoutedEntry,
	bound?: Bound,
) =>
	ovr(
		entries.map((entry) => shifted(entry, entry === moved ? bound : undefined)),
	);

// Scouting errors are independent across players, so each one's effect on the team rating is measured alone and the effects add in quadrature. Moving every player to his worst case at once would claim far more uncertainty than the scouts have
export const scoutedTeamRating = (entries: readonly ScoutedEntry[]): Range => {
	const est = ratingWith(entries);
	const spread = (bound: Bound) =>
		Math.sqrt(
			entries.reduce(
				(sum, entry) => sum + (ratingWith(entries, entry, bound) - est) ** 2,
				0,
			),
		);
	return {
		est,
		lo: Math.round(est - spread("lo")),
		hi: Math.round(est + spread("hi")),
	};
};
