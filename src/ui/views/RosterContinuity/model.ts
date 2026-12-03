import { pct } from "@fne/kernel";
import type { View } from "@fne/contract";

export type ContinuityView = View<"rosterContinuity">;
export type TeamRow = { abbrev: string; values: (number | undefined)[] };

const SEASONS_SHOWN = 10;

// The worker sends one row per season with a value per team, a team reads better as one row across seasons
export const teamRows = (
	view: Pick<ContinuityView, "abbrevs" | "seasons">,
): TeamRow[] =>
	view.seasons.length === 0
		? []
		: view.abbrevs.map((abbrev, t) => ({
				abbrev,
				values: view.seasons.slice(0, SEASONS_SHOWN).map((row) => row[t]),
			}));

export const pctText = (share: number | undefined) =>
	share === undefined ? "" : pct(share);

// The scale runs from the lowest to the highest share shown, so the colors separate the teams on screen
export const shareDomain = (rows: readonly TeamRow[]): [number, number] => {
	const shares = rows
		.flatMap((row) => row.values)
		.filter((v) => v !== undefined);
	return [Math.min(...shares), Math.max(...shares)];
};
