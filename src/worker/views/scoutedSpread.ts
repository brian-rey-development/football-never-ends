import {
	scoutedTeamRating,
	type ScoutedEntry,
} from "../core/team/scoutedRating.ts";

// Football never shows a team's rating as one number, so each rating carries the scouts' spread around it
export const scoutedSpread = (players: readonly ScoutedEntry[]) => {
	const { est, lo, hi } = scoutedTeamRating(players);
	return { below: est - lo, above: hi - est };
};

export const around = (
	value: number,
	spread: { below: number; above: number } | undefined,
) =>
	spread
		? ([
				Math.round(value - spread.below),
				Math.round(value + spread.above),
			] as const)
		: undefined;
