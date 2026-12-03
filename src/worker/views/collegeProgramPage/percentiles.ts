import { median, percentileRank } from "@fne/kernel";
import { type MetricDef } from "@fne/football";
import type { CollegeSeason, CollegeStanding, CollegeTeam } from "@fne/college";
import type { SeasonFacts } from "../../core/college/index.ts";
import { trackedRate } from "../collegePrograms.ts";
import { TEAM_METRIC } from "../footballAnalytics/teamMetrics.ts";
import {
	type Stats,
	type PercentileKey,
	type PercentileRow,
	standingOf,
} from "./types.ts";
import { perGame } from "./tiles.ts";

const PERCENT = 100;

type Measure = {
	key: PercentileKey;
	label: string;
	digits: number;
	lowerIsBetter: boolean;
	unit?: string;
	tip?: string;
	neutral?: true;
	of: (record: CollegeStanding, sums: Stats | undefined) => number | undefined;
};

const PERCENT_UNIT = "%";

const rateOf =
	(def: MetricDef, scale = 1) =>
	(_record: CollegeStanding, sums: Stats | undefined) => {
		const rate = trackedRate(sums, def);
		return rate === undefined ? undefined : rate * scale;
	};

const yardsOf = (record: CollegeStanding, sums: Stats | undefined) =>
	sums ? perGame((sums.pssYds ?? 0) + (sums.rusYds ?? 0), record) : undefined;

const MEASURES: Measure[] = [
	{
		key: "pointsFor",
		label: "Points per game",
		digits: 1,
		lowerIsBetter: false,
		of: (record) => perGame(record.pf, record),
	},
	{
		key: "pointsAgainst",
		label: "Points allowed",
		digits: 1,
		lowerIsBetter: true,
		of: (record) => perGame(record.pa, record),
	},
	{
		key: "yardsFor",
		label: "Yards per game",
		digits: 0,
		lowerIsBetter: false,
		of: yardsOf,
	},
	{
		key: "epaPlay",
		label: "EPA per play",
		digits: 2,
		lowerIsBetter: false,
		tip: "Offense. Expected points added per snap, above zero beats an average play",
		of: rateOf(TEAM_METRIC.epaPlay),
	},
	{
		key: "success",
		label: "Success rate",
		digits: 1,
		lowerIsBetter: false,
		unit: PERCENT_UNIT,
		tip: "Offense. Share of plays with positive EPA",
		of: rateOf(TEAM_METRIC.success, PERCENT),
	},
	{
		key: "passRate",
		label: "Pass rate",
		digits: 1,
		lowerIsBetter: false,
		unit: PERCENT_UNIT,
		neutral: true,
		tip: "Share of offensive plays that were dropbacks, sacks included",
		of: rateOf(TEAM_METRIC.dropbackRate, PERCENT),
	},
];

const rowFrom = (
	measure: Measure,
	value: number,
	percentile: number,
	middle: number,
): PercentileRow => ({
	key: measure.key,
	label: measure.label,
	percentile,
	value,
	median: middle,
	digits: measure.digits,
	...(measure.unit === undefined ? {} : { unit: measure.unit }),
	...(measure.tip === undefined ? {} : { tip: measure.tip }),
	...(measure.neutral ? { neutral: true as const } : {}),
});

const percentileRow = (
	measure: Measure,
	team: CollegeTeam,
	teams: readonly CollegeTeam[],
	doc: CollegeSeason,
	facts: SeasonFacts | undefined,
): PercentileRow | undefined => {
	const valueOf = (t: CollegeTeam) =>
		measure.of(standingOf(doc, t.ctid), facts?.teams.get(t.ctid));
	const own = valueOf(team);
	const others = teams
		.filter((t) => t.ctid !== team.ctid)
		.map(valueOf)
		.filter((value): value is number => value !== undefined);
	if (own === undefined) {
		return undefined;
	}
	const percentile = percentileRank(own, others, {
		lowerIsBetter: measure.lowerIsBetter,
	});
	const middle = median([own, ...others]);
	return percentile === undefined || middle === undefined
		? undefined
		: rowFrom(measure, own, percentile, middle);
};

export const shapePercentiles = (
	team: CollegeTeam,
	teams: readonly CollegeTeam[],
	doc: CollegeSeason,
	facts: SeasonFacts | undefined,
): PercentileRow[] =>
	MEASURES.flatMap((measure) => {
		const row = percentileRow(measure, team, teams, doc, facts);
		return row ? [row] : [];
	});
