import { isInReportMemory, REPORTS_PER_SEASON_LIMIT } from "./constants.ts";
import {
	PUBLIC_TID,
	type AiScoutingReport,
	type ReportKnowledge,
	type ScoutingPlayer,
} from "./types.ts";
import type { ScoutingWorld } from "./world.ts";

// A report from an imported file can have any precision, and one that is not a positive number would make a variance that is zero, negative or not a number
const isUsableReport = (precision: number) =>
	Number.isFinite(precision) && precision > 0;

const NO_REPORTS: readonly ReportKnowledge[] = [];

// A user team's reports are the ones it asked for, an AI team's are the ones its scouts spent their weeks on
const getUserReports = (p: ScoutingPlayer, perspectiveTid: number) =>
	(p.scoutingReports ?? [])
		.filter(
			(report) =>
				report.tid === perspectiveTid && isUsableReport(report.precision),
		)
		.map((report, first): ReportKnowledge => ({
			deliveredSeason: report.deliveredSeason,
			precision: report.precision,
			count: 1,
			first,
		}));

const isNumberField = (entry: object, key: string) =>
	typeof Reflect.get(entry, key) === "number";

const hasAiEntryShape = (entry: unknown): entry is AiScoutingReport =>
	typeof entry === "object" &&
	entry !== null &&
	["season", "precision", "count", "first"].every((key) =>
		isNumberField(entry, key),
	);

// A league file can hold anything, and one bad player must never throw in the draft, free agency or a trade, so what is stored is checked where it is read. An entry that is not a plain count of reports of a season in the memory is dropped.
const isUsableAiEntry = (report: AiScoutingReport, season: number) =>
	isUsableReport(report.precision) &&
	Number.isInteger(report.count) &&
	report.count >= 1 &&
	report.count <= REPORTS_PER_SEASON_LIMIT &&
	Number.isFinite(report.season) &&
	Number.isFinite(report.first) &&
	isInReportMemory(report.season, season);

// A team's reports of one season are one entry, so a file with several of the same season is read as one, with what they add together, and never as more reports than a season can hold
const foldSeasons = (reports: readonly AiScoutingReport[]) => {
	const bySeason = new Map<number, AiScoutingReport>();
	for (const report of reports) {
		const found = bySeason.get(report.season);
		if (found === undefined) {
			bySeason.set(report.season, report);
			continue;
		}
		const count = Math.min(
			found.count + report.count,
			REPORTS_PER_SEASON_LIMIT,
		);
		const total =
			found.precision * found.count + report.precision * report.count;
		bySeason.set(report.season, {
			season: report.season,
			count,
			precision: total / (found.count + report.count),
			first: Math.min(found.first, report.first),
		});
	}
	return [...bySeason.values()];
};

const getAiReports = (
	p: ScoutingPlayer,
	perspectiveTid: number,
	season: number,
) => {
	const stored: unknown = p.aiScoutingReports?.[perspectiveTid];
	if (!Array.isArray(stored)) {
		return NO_REPORTS;
	}
	return foldSeasons(
		stored
			.filter(hasAiEntryShape)
			.filter((report) => isUsableAiEntry(report, season)),
	).map((report): ReportKnowledge => ({
		deliveredSeason: report.season,
		precision: report.precision,
		count: report.count,
		first: report.first,
	}));
};

// The user's own team gets its scouts' reports when the AI is running it, on top of the ones it asked for
export const getTeamReports = (
	p: ScoutingPlayer,
	perspectiveTid: number,
	userPerspective: boolean,
	world: ScoutingWorld,
) => {
	if (perspectiveTid === PUBLIC_TID) {
		return NO_REPORTS;
	}
	const asked = userPerspective
		? getUserReports(p, perspectiveTid)
		: NO_REPORTS;
	return world.userControlsTeam(perspectiveTid)
		? asked
		: [...asked, ...getAiReports(p, perspectiveTid, world.season)];
};

export const getReportPrecisionFor = (reports: readonly ReportKnowledge[]) =>
	reports.reduce((total, report) => total + report.precision * report.count, 0);
