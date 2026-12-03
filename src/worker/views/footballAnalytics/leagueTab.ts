import { type LeagueTabData, toAxis, type MetricDef } from "@fne/football";
import type { SeasonData } from "./load.ts";
import {
	CLASSIC_METRICS,
	defenseView,
	TEAM_METRIC,
	valueOf,
} from "./teamMetrics.ts";

const LEAGUE_METRICS: MetricDef[] = [
	TEAM_METRIC.epaPlay,
	TEAM_METRIC.success,
	TEAM_METRIC.epaDropback,
	TEAM_METRIC.epaRun,
	TEAM_METRIC.explosive,
	TEAM_METRIC.pointsPerDrive,
	TEAM_METRIC.adot,
	TEAM_METRIC.dropbackRate,
	TEAM_METRIC.goRate,
];

const valuesOf = (metrics: MetricDef[], read: (def: MetricDef) => number) =>
	Object.fromEntries(metrics.map((def) => [def.key, read(def)]));

// A season played before advanced tracking compares teams on box score rates instead of EPA
export const leagueTab = (
	data: SeasonData,
	tracked: boolean,
): LeagueTabData => {
	const metrics = tracked ? LEAGUE_METRICS : CLASSIC_METRICS;
	return {
		metrics: metrics.map(toAxis),
		rows: data.teams.map((team) => {
			const totals = data.totals.find((t) => t.tid === team.tid)?.totals ?? {};
			return {
				team,
				offense: valuesOf(metrics, (def) => valueOf(def, totals)),
				defense: valuesOf(metrics, (def) => valueOf(def, defenseView(totals))),
			};
		}),
	};
};
