import { mean } from "@fne/kernel";
import { getAgreement } from "./agreement.ts";
import { isExactRating } from "./measurables.ts";
import { getIndex } from "./timeline.ts";
import type { TimelineReport, TimelineStore } from "./timelineStore.ts";
import type { Agreement, SdContext } from "./types.ts";

// The report spreads of a rating, for the reports delivered up to a season
const getReportSpreads = (
	ratingKey: string,
	reports: readonly TimelineReport[],
) => reports.map((report) => report.spread(ratingKey));

export type ReportReading = {
	agreement: Record<string, Agreement>;
	lastScoutedSeason: number;
};

// What the team's reports on the player, delivered up to the row's season, say about how much their scouts agreed on each rating, or nothing if there are none. Readings of several reports pool, so a rating is Split when the scouts spread widely over all of them.
export const readReports = (
	timelines: TimelineStore,
	context: SdContext,
	ratingKeys: readonly string[],
): ReportReading | undefined => {
	const timeline = timelines.get(context);
	const index = getIndex(timeline, context.rowSeason);
	const counted = timeline.reports.filter((report) => report.offset <= index);
	if (counted.length === 0) {
		return undefined;
	}
	const agreement: Record<string, Agreement> = {};
	for (const key of ratingKeys) {
		if (!isExactRating(key)) {
			const spreads = getReportSpreads(key, counted);
			agreement[key] = getAgreement(
				mean(spreads) ?? Number.NaN,
				counted.length,
			);
		}
	}
	return {
		agreement,
		lastScoutedSeason: Math.max(...counted.map((report) => report.season)),
	};
};
