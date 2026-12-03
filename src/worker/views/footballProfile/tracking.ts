import type {
	MetricDef,
	StatTotals,
	Lead,
	PositionConfig,
} from "@fne/football";

// Seasons played before advanced stats existed have no tracked counters, so their metrics would all read zero
export const isTrackedSeason = (league: StatTotals) => (league.advGp ?? 0) > 0;

export const visibleGroups = (
	groups: [string, MetricDef[]][],
	tracked: boolean,
): [string, MetricDef[]][] =>
	tracked
		? groups
		: groups.flatMap(([name, defs]) => {
				const shown = defs.filter((def) => !def.tracked);
				return shown.length > 0 ? [[name, shown] as [string, MetricDef[]]] : [];
			});

export const visibleSupporting = (defs: MetricDef[], tracked: boolean) =>
	tracked ? defs : defs.filter((def) => !def.tracked);

export const leadFor = (config: PositionConfig, tracked: boolean): Lead =>
	tracked ? config.lead : (config.untrackedLead ?? config.lead);
