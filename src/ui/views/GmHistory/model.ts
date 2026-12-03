import type { View } from "@fne/contract";
import type { StatItem } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { summaryItems as teamSummaryItems } from "../TeamHistory/model.ts";

export type GmHistoryView = View<"gmHistory">;
export type TeamStint = GmHistoryView["teamHistories"][number];
const seasonCount = (view: Pick<GmHistoryView, "teamHistories">) =>
	Math.sumPrecise(view.teamHistories.map((stint) => stint.history.length));

export const summaryItems = (view: GmHistoryView): StatItem[] =>
	teamSummaryItems({ ...view, numSeasons: seasonCount(view) });

// Newest first, across every team the user ran
export const allSeasons = (view: Pick<GmHistoryView, "teamHistories">) =>
	view.teamHistories
		.flatMap((stint) => stint.history)
		.toSorted((a, b) => b.season - a.season);

export const stintName = (stint: TeamStint) => stint.history[0]?.name ?? "";

export const stintSpan = (stint: TeamStint) => {
	const seasons = stint.history.map((h) => h.season);
	const first = Math.min(...seasons);
	const last = Math.max(...seasons);
	return first === last
		? String(first)
		: fill(copy.gmHistory.span, { first, last });
};

export const stintRecord = (stint: TeamStint) =>
	`${helpers.formatRecord({
		won: stint.totalWon,
		lost: stint.totalLost,
		tied: stint.totalTied,
		otl: stint.totalOtl,
	})} (${helpers.roundWinp(stint.totalWinp)})`;
