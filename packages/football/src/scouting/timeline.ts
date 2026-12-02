import { SCOUTING_CONSTANTS } from "./constants.ts";
import { getMeasurableMultiplier, isExactRating } from "./measurables.ts";
import {
	getAgeNoise,
	getInjuryNoise,
	getVarianceClass,
} from "./processNoise.ts";
import { getReportQuality } from "./agreement.ts";
import { KEY_SEPARATOR } from "./encoding.ts";
import type {
	Evidence,
	RatingKnowledge,
	Series,
	Timeline,
	TimelineStore,
} from "./timelineStore.ts";
import type { SdContext } from "./types.ts";

const PRIOR_VARIANCE = 1 / SCOUTING_CONSTANTS.PRIOR_PRECISION;
const SKILL_CLASS = "skill";

// What the variance grows by when a season passes: what the rating can have changed since the last look, never what it did change
const computeGrowth = (
	timeline: Timeline,
	varianceClass: string,
	bornYear: number,
) =>
	timeline.severities.map((severities, i) => {
		const injury = severities.reduce(
			(total, severity) => total + getInjuryNoise(varianceClass, severity),
			0,
		);
		return getAgeNoise(varianceClass, timeline.start + i - bornYear) + injury;
	});

const getGrowth = (
	timeline: Timeline,
	varianceClass: string,
	bornYear: number,
) => {
	let growth = timeline.growth.get(varianceClass);
	if (!growth) {
		growth = computeGrowth(timeline, varianceClass, bornYear);
		timeline.growth.set(varianceClass, growth);
	}
	return growth;
};

type Filter = { variance: number; leanWeight: number };

// Between seasons what the team knew goes stale, and none of it is left once the variance is back at the prior, lean included
const grow = (filter: Filter, growth: number, top: number): Filter => {
	const grown = filter.variance + growth;
	return grown >= top
		? { variance: top, leanWeight: 0 }
		: { variance: grown, leanWeight: filter.leanWeight };
};

// A season's evidence adds precision, and the share of the posterior that comes from the team's own leaning evidence is carried along with it, because a reading is the precision weighted mean of what the team knows
const learn = (
	filter: Filter,
	evidence: Evidence,
	extra: number,
	multiplier: number,
): Filter => {
	const before = 1 / filter.variance;
	const after = before + (evidence.total + extra) * multiplier;
	const leaning = (evidence.leaning + extra) * multiplier;
	return {
		variance: 1 / after,
		leanWeight: (before * filter.leanWeight + leaning) / after,
	};
};

// A Kalman filter on one rating
const buildSeries = (
	timeline: Timeline,
	added: readonly number[],
	bornYear: number,
	varianceClass: string,
	multiplier: number,
): Series => {
	const top = PRIOR_VARIANCE / multiplier;
	const loadScale = 1 / Math.sqrt(multiplier);
	const growth = getGrowth(timeline, varianceClass, bornYear);
	let filter: Filter = { variance: top, leanWeight: 0 };
	const knowledge = timeline.evidence.map((evidence, i) => {
		filter = i === 0 ? filter : grow(filter, growth[i]!, top);
		filter = learn(filter, evidence, added[i] ?? 0, multiplier);
		const { variance, leanWeight } = filter;
		return { variance, leanWeight, leanLoad: leanWeight * loadScale };
	});
	return { knowledge };
};

const getQualities = (timeline: Timeline, ratingKey: string) =>
	timeline.reports.map((report) => getReportQuality(report.spread(ratingKey)));

// What the reports add to each season of a rating, once they are counted at the quality their scouts' agreement gives them. A report is the team's own evidence, so it adds to what leans as well.
const addedByReports = (
	timeline: Timeline,
	qualities: readonly number[],
): number[] => {
	const added = new Array<number>(timeline.evidence.length).fill(0);
	for (const [i, report] of timeline.reports.entries()) {
		added[report.offset]! += report.precision * qualities[i]!;
	}
	return added;
};

const NO_REPORTS: readonly number[] = [];

const buildSeriesFor = (
	timeline: Timeline,
	context: SdContext,
	ratingKey: string,
	multiplier: number,
	added: readonly number[],
) =>
	buildSeries(
		timeline,
		added,
		context.bornYear,
		getVarianceClass(ratingKey),
		multiplier,
	);

const seriesClassKeys = new Map<string, string>();

// What ratings share a series by, which only depends on the rating and the sport, so it is built once per rating
const getSeriesClassKey = (ratingKey: string, multiplier: number) => {
	let key = seriesClassKeys.get(ratingKey);
	if (key === undefined) {
		key = `${getVarianceClass(ratingKey)}${KEY_SEPARATOR}${multiplier}`;
		seriesClassKeys.set(ratingKey, key);
	}
	return key;
};

// A timeline without reports gives every rating of a class the same series. With reports each rating has its own, because its scouts agreed on it to their own degree.
const computeSeries = (
	timeline: Timeline,
	context: SdContext,
	ratingKey: string,
) => {
	const multiplier = getMeasurableMultiplier(ratingKey);
	if (timeline.reports.length > 0) {
		const qualities = getQualities(timeline, ratingKey);
		const added = addedByReports(timeline, qualities);
		return buildSeriesFor(timeline, context, ratingKey, multiplier, added);
	}
	const classKey = getSeriesClassKey(ratingKey, multiplier);
	const shared =
		timeline.series.get(classKey) ??
		buildSeriesFor(timeline, context, ratingKey, multiplier, NO_REPORTS);
	timeline.series.set(classKey, shared);
	return shared;
};

const getSeries = (
	timeline: Timeline,
	context: SdContext,
	ratingKey: string,
) => {
	let series = timeline.series.get(ratingKey);
	if (!series) {
		series = computeSeries(timeline, context, ratingKey);
		timeline.series.set(ratingKey, series);
	}
	return series;
};

export const getIndex = (timeline: Timeline, rowSeason: number) =>
	Math.max(
		0,
		Math.min(timeline.evidence.length - 1, rowSeason - timeline.start),
	);

const EXACT: RatingKnowledge = { variance: 0, leanWeight: 0, leanLoad: 0 };

// What the team knows of each rating in the row's season. The timeline is worked out once per player and what the team knows, and shared by every rating.
export const createRatingKnowledge = (
	timelines: TimelineStore,
	context: SdContext,
) => {
	const timeline = timelines.get(context);
	const index = getIndex(timeline, context.rowSeason);
	return (ratingKey: string): RatingKnowledge => {
		if (isExactRating(ratingKey)) {
			return EXACT;
		}
		return getSeries(timeline, context, ratingKey).knowledge[index]!;
	};
};

const POTENTIAL_KEY = "potential";

// The variance a player's potential error scales with, which is a rating of the sport's main skill class with every report at its nominal worth, because potential is not read off any one rating's agreement
export const getSkillVariance = (
	timelines: TimelineStore,
	context: SdContext,
) => {
	const timeline = timelines.get(context);
	let series = timeline.series.get(POTENTIAL_KEY);
	if (!series) {
		series = buildSeries(
			timeline,
			addedByReports(
				timeline,
				timeline.reports.map(() => 1),
			),
			context.bornYear,
			SKILL_CLASS,
			1,
		);
		timeline.series.set(POTENTIAL_KEY, series);
	}
	return series.knowledge[getIndex(timeline, context.rowSeason)]!.variance;
};
