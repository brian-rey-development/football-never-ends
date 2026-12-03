import { copy, fill } from "../../copy.ts";
import type { View } from "@fne/contract";
import { helpers } from "../../util/helpers.ts";

export type RecordsView = View<"awardsRecords">;
export type Winner = RecordsView["awardsRecords"][number];

// Seasons grouped by the team the player won with, so a career that moved reads as "BOS 2026-2028, NYC 2030"
export const seasonsText = (a: Pick<Winner, "years">) =>
	Object.entries(Object.groupBy(a.years, (row) => row.team))
		.map(
			([team, rows]) =>
				`${team} ${helpers.yearRanges((rows ?? []).map((row) => row.season)).join(", ")}`,
		)
		.join("; ");

export const draftText = (a: Pick<Winner, "draft">) =>
	a.draft.round > 0
		? fill(copy.league.shared.roundPick, {
				round: a.draft.round,
				pick: a.draft.pick,
			})
		: copy.league.shared.undrafted;

export const statusText = (a: Pick<Winner, "hof" | "retired">) => {
	if (a.hof) {
		return copy.league.shared.hallOfFame;
	}
	return a.retired ? copy.awardsRecords.retired : copy.league.shared.active;
};

export const firstSeason = (a: Pick<Winner, "years">) =>
	Math.min(...a.years.map((y) => y.season));
