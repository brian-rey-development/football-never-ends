import { median, midRankLookup } from "@fne/kernel";
import { EVIDENCE_KEYS } from "../../../../../common/executiveEvidenceKeys.ts";
import type { PercentileMetric } from "../../../../../common/executiveEvidenceTypes.ts";
import type {
	EvidenceKey,
	EvidenceMetric,
} from "../../../../../common/executiveEvidenceTypes.ts";

const valuesForKey = (
	byTeam: ReadonlyMap<number, EvidenceMetric[]>,
	key: EvidenceKey,
): number[] =>
	[...byTeam.values()].flatMap((metrics) => {
		const value = metrics.find((m) => m.key === key)?.value;
		return typeof value === "number" ? [value] : [];
	});

const mediansByKey = (
	byTeam: ReadonlyMap<number, EvidenceMetric[]>,
): Map<EvidenceKey, number | null> =>
	new Map(
		EVIDENCE_KEYS.map((key) => [
			key,
			median(valuesForKey(byTeam, key)) ?? null,
		]),
	);

const lookupsByKey = (
	byTeam: ReadonlyMap<number, EvidenceMetric[]>,
): Map<EvidenceKey, Map<number, number>> =>
	new Map(
		EVIDENCE_KEYS.map((key) => [key, midRankLookup(valuesForKey(byTeam, key))]),
	);

const rankOf = (value: number | null, league: readonly number[]) =>
	value === null ? null : 1 + league.filter((v) => v > value).length;

const leagueByKey = (byTeam: ReadonlyMap<number, EvidenceMetric[]>) =>
	new Map(
		EVIDENCE_KEYS.map((key) => [
			key,
			valuesForKey(byTeam, key).toSorted((a, b) => a - b),
		]),
	);

export const withLeaguePercentiles = (
	byTeam: ReadonlyMap<number, EvidenceMetric[]>,
): Map<number, PercentileMetric[]> => {
	const lookups = lookupsByKey(byTeam);
	const medians = mediansByKey(byTeam);
	const leagues = leagueByKey(byTeam);
	const withPercentile = (metric: EvidenceMetric): PercentileMetric => {
		const league = leagues.get(metric.key) ?? [];
		return {
			...metric,
			percentile:
				metric.value === null
					? null
					: (lookups.get(metric.key)?.get(metric.value) ?? null),
			median: medians.get(metric.key) ?? null,
			rank: rankOf(metric.value, league),
			league,
		};
	};
	return new Map(
		[...byTeam].map(([tid, metrics]) => [tid, metrics.map(withPercentile)]),
	);
};
