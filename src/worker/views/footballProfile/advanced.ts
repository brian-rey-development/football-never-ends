import { percentileRank, medianOr } from "@fne/kernel";
import {
	formatProfileValue,
	type ProfileTable,
	type ProfileTableRow,
	type SeasonPool,
	type MetricDef,
	type PositionConfig,
} from "@fne/football";
import type { Player } from "../../../common/types/player.ts";
import g from "../../util/g.ts";
import { careerTotals, metricCells, playedSeasons } from "./career.ts";
import { loadPool, seasonTotals, teamsIn } from "./pool.ts";
import { isTrackedSeason } from "./tracking.ts";

const MAX_POOL_SEASONS = 12;
const NOT_TRACKED = "–";

const isBlank = (def: MetricDef, pool: SeasonPool) =>
	def.tracked === true && !isTrackedSeason(pool.league);

const poolValues = (def: MetricDef, pool: SeasonPool) =>
	pool.qualified.map((entry) => def.value(entry.totals, entry.context));

const cellOf = (def: MetricDef, pool: SeasonPool) =>
	isBlank(def, pool)
		? NOT_TRACKED
		: formatProfileValue(
				def.value(pool.subject.totals, pool.subject.context),
				def.format,
			);

const percentileIn = (def: MetricDef, pool: SeasonPool) => {
	const mine = pool.qualified.find((e) => e.pid === pool.subject.pid);
	if (!mine || isBlank(def, pool)) {
		return undefined;
	}
	return percentileRank(
		def.value(mine.totals, mine.context),
		poolValues(def, pool),
		{ lowerIsBetter: def.lowerIsBetter === true },
	);
};

const rowFrom = (
	p: Player,
	season: number,
	defs: MetricDef[],
	pool: SeasonPool | undefined,
): ProfileTableRow => ({
	season,
	team: teamsIn(p, season),
	cells: pool
		? defs.map((def) => cellOf(def, pool))
		: metricCells(defs)(seasonTotals(p, season)),
	percentiles: defs.map((def) => (pool ? percentileIn(def, pool) : undefined)),
	current: season === g.get("season"),
});

const leagueRow = (defs: MetricDef[], pool: SeasonPool, season: number) => ({
	season,
	cells: defs.map((def) =>
		isBlank(def, pool)
			? NOT_TRACKED
			: formatProfileValue(medianOr(poolValues(def, pool), 0), def.format),
	),
});

// Only the latest seasons load a pool of the whole position, so a long career stays cheap
const loadPools = (
	p: Player,
	seasons: number[],
	pos: string,
	config: PositionConfig,
) =>
	Promise.all(
		seasons.map((season, i) =>
			i >= seasons.length - MAX_POOL_SEASONS
				? loadPool(p, season, pos, config)
				: undefined,
		),
	);

export const getAdvanced = async (
	p: Player,
	pos: string,
	config: PositionConfig,
): Promise<ProfileTable | undefined> => {
	const seasons = playedSeasons(p);
	if (seasons.length === 0) {
		return undefined;
	}
	const defs = config.advanced;
	const pools = await loadPools(p, seasons, pos, config);
	const latest = pools.at(-1);
	return {
		columns: defs.map((def) => ({ label: def.short, title: def.label })),
		rows: seasons.map((season, i) => rowFrom(p, season, defs, pools[i])),
		total:
			seasons.length > 1
				? metricCells(defs)(
						careerTotals(seasons.map((season) => seasonTotals(p, season))),
					)
				: undefined,
		league: latest ? leagueRow(defs, latest, seasons.at(-1)!) : undefined,
	};
};
