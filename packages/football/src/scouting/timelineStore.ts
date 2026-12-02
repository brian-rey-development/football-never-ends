import { createGenerationMap } from "./generationMap.ts";
import { getBudgetPrecision, SCOUTING_CONSTANTS } from "./constants.ts";
import { DEFAULT_LEVEL } from "../budgetLevel.ts";
import type { InjurySeverity } from "./injurySeverity.ts";
import { createSpreadSource } from "./agreement.ts";
import {
	KEY_SEPARATOR,
	parseInjuries,
	parseReports,
	parseSeasons,
	parseShares,
} from "./encoding.ts";
import { PUBLIC_TID, type ReportKnowledge, type SdContext } from "./types.ts";

// Per generation, so at most twice this many are kept. A timeline with reports is the only kind that is not shared (about 17 KB with two reports, 20 KB with ten and 30 KB with forty, measured with BENCH_MEMORY), so this keeps the timelines near 60 MB at most, and a draft where thirty teams each hold reports on sixty prospects fits in one generation.
export const MAX_TIMELINES = 1_800;

export type Evidence = {
	// Everything the season adds, before the rating's own multiplier
	total: number;

	// The part of it that has the team's own lean in it
	leaning: number;
};

export type Series = { knowledge: RatingKnowledge[] };

export type RatingKnowledge = {
	variance: number;
	leanWeight: number;

	// How much of the rating's error is the lean of its department, in units of that lean. A measurable is read off a clock and not judged, and its noise is smaller by the square root of its multiplier, so its lean is too.
	leanLoad: number;
};

export type TimelineReport = {
	season: number;

	// Position in the timeline of the season the report was delivered
	offset: number;
	precision: number;

	// Which of the team's reports on the player it is, which its spread is drawn for
	ordinal: number;

	// The spread of its scouts on a rating
	spread: (ratingKey: string) => number;
};

export type Timeline = {
	start: number;

	// What each season adds without the team's reports, which add a precision of their own to each rating
	evidence: Evidence[];
	reports: TimelineReport[];
	severities: InjurySeverity[][];
	series: Map<string, Series>;

	// What the variance of a rating of each class grows by going into each season, which reports and a rating's multiplier do not change
	growth: Map<string, number[]>;
};

// The team knows at least what the market knows, so a perspective on the public error stream has a budget no lower than the market's
const getBudgetLevel = (context: SdContext) =>
	context.errorTid === PUBLIC_TID
		? Math.max(context.scoutingLevel, DEFAULT_LEVEL)
		: context.scoutingLevel;

// A report from before the draft year or the season is still evidence, so the timeline begins at the earliest of them
const getStart = (context: SdContext, reports: readonly ReportKnowledge[]) =>
	Math.min(
		context.draftYear,
		context.season,
		...reports.map((report) => report.deliveredSeason),
	);

// The team's own scouts and coaches are where its lean comes in. For an AI team that is its budget and its reports, for the user it is the reports it asked for, and both have the coaches' practice at a smaller share. The market's evidence has no lean.
const getBudgetLeaning = (context: SdContext, budget: number) =>
	context.errorTid === PUBLIC_TID ? 0 : budget;

const buildEvidence = (context: SdContext, start: number) => {
	const own = parseSeasons(context.ownSeasons);
	const shares = parseShares(context.playShares);
	const budget = getBudgetPrecision(getBudgetLevel(context));
	const evidence: Evidence[] = [];
	for (let season = start; season <= context.season; season++) {
		const ownPrecision = own.has(season) ? SCOUTING_CONSTANTS.OWN_TEAM : 0;
		evidence.push({
			total:
				budget +
				SCOUTING_CONSTANTS.PUBLIC_PER_YEAR * (shares.get(season) ?? 0) +
				ownPrecision,
			leaning:
				getBudgetLeaning(context, budget) +
				SCOUTING_CONSTANTS.OWN_BIAS_FACTOR * ownPrecision,
		});
	}
	return evidence;
};

const buildReports = (
	context: SdContext,
	start: number,
	reports: readonly ReportKnowledge[],
): TimelineReport[] =>
	reports
		.filter((report) => report.deliveredSeason <= context.season)
		.flatMap((report) =>
			Array.from({ length: report.count }, (_, i) => ({
				season: report.deliveredSeason,
				offset: report.deliveredSeason - start,
				precision: report.precision,
				ordinal: report.first + i,
				spread: createSpreadSource(
					context.seed,
					context.playerKey,
					context.biasTid,
					report.first + i,
				),
			})),
		);

const buildSeverities = (context: SdContext, start: number) => {
	const severities: InjurySeverity[][] = [];
	for (let season = start; season <= context.season; season++) {
		severities.push([]);
	}
	for (const { season, severity } of parseInjuries(context.injuryHistory)) {
		severities[season - start]?.push(severity);
	}
	return severities;
};

// A report's spread is drawn for the league, player and team, so a timeline with reports can't be shared between them
const getReportKey = (context: SdContext) =>
	context.reportHistory === ""
		? ""
		: [context.seed, context.playerKey, context.biasTid].join(KEY_SEPARATOR);

// The error stream does not change what a team knows, only whether it is the market, so every AI team that knows a player alike shares his timeline
const getTimelineKey = (context: SdContext) => {
	const separator = KEY_SEPARATOR;
	return `${getBudgetLevel(context)}${separator}${context.season}${separator}${context.errorTid === PUBLIC_TID ? 1 : 0}${separator}${context.bornYear}${separator}${context.draftYear}${separator}${context.ownSeasons}${separator}${context.reportHistory}${separator}${context.injuryHistory}${separator}${context.playShares}${separator}${getReportKey(context)}`;
};

const buildTimeline = (context: SdContext): Timeline => {
	const reports = parseReports(context.reportHistory);
	const start = getStart(context, reports);
	return {
		start,
		evidence: buildEvidence(context, start),
		reports: buildReports(context, start, reports),
		severities: buildSeverities(context, start),
		series: new Map<string, Series>(),
		growth: new Map<string, number[]>(),
	};
};

// What an estimator keeps of the timelines it has made. A timeline belongs to one league, so it is dropped when a context from another comes, and clear() lets the app release all of them when the league closes.
export const createTimelineStore = () => {
	const timelines = createGenerationMap<Timeline>(MAX_TIMELINES, () => 1);
	let league: number | undefined;

	// A context is not changed once it is made, so the timeline found for it is found once, however many ratings, intervals and readings of the estimate ask for it
	let ofContext = new WeakMap<SdContext, Timeline>();

	const find = (context: SdContext): Timeline => {
		if (league !== context.lid) {
			timelines.clear();
			league = context.lid;
		}
		const key = getTimelineKey(context);
		const found = timelines.get(key);
		if (found) {
			return found;
		}
		const timeline = buildTimeline(context);
		timelines.set(key, timeline);
		return timeline;
	};

	const get = (context: SdContext): Timeline => {
		const known = ofContext.get(context);
		if (known) {
			return known;
		}
		const timeline = find(context);
		ofContext.set(context, timeline);
		return timeline;
	};

	const clear = () => {
		timelines.clear();
		ofContext = new WeakMap();
		league = undefined;
	};

	return { get, size: timelines.size, clear };
};

export type TimelineStore = ReturnType<typeof createTimelineStore>;
