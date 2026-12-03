import { percentileRank, medianOr } from "@fne/kernel";
import {
	type ProfileGames,
	type ProfileKickBucket,
	type ProfileLead,
	type ProfileMarket,
	type ProfileMetric,
	type ProfilePerformance,
	type PoolEntry,
	type SeasonPool,
	toAxis,
	fgBucketsOf,
	type MetricDef,
	getPositionConfig,
	type Lead,
	type PositionConfig,
} from "@fne/football";
import type { Player } from "../../../common/types/player.ts";
import { formatCell, getGames } from "./games.ts";
import { loadPool, teamsIn } from "./pool.ts";
import {
	isTrackedSeason,
	leadFor,
	visibleGroups,
	visibleSupporting,
} from "./tracking.ts";

const valueOf = (def: MetricDef, entry: PoolEntry) =>
	def.value(entry.totals, entry.context);

const toMetric = (
	def: MetricDef,
	pool: SeasonPool,
	qualified: boolean,
): ProfileMetric => {
	const values = pool.qualified.map((entry) => valueOf(def, entry));
	const value = valueOf(def, pool.subject);
	return {
		...toAxis(def),
		value,
		median: medianOr(values, 0),
		percentile:
			qualified && values.length > 0
				? percentileRank(value, values, {
						lowerIsBetter: def.lowerIsBetter === true,
					})
				: undefined,
	};
};

const scatterPoint = (
	entry: PoolEntry,
	x: MetricDef,
	y: MetricDef,
	subjectPid: number,
) => ({
	pid: entry.pid,
	name: entry.name,
	abbrev: entry.abbrev,
	x: valueOf(x, entry),
	y: valueOf(y, entry),
	mine: entry.mine,
	subject: entry.pid === subjectPid,
});

const withSubject = (pool: SeasonPool) =>
	pool.qualified.some((e) => e.pid === pool.subject.pid)
		? pool.qualified
		: [...pool.qualified, pool.subject];

const buildLead = (lead: Lead, pool: SeasonPool): ProfileLead => {
	if (lead.kind === "scatter") {
		const points = withSubject(pool).map((e) =>
			scatterPoint(e, lead.x, lead.y, pool.subject.pid),
		);
		return {
			kind: "scatter",
			title: lead.title,
			x: toAxis(lead.x),
			y: toAxis(lead.y),
			points,
		};
	}
	const values = pool.qualified.map((entry) => valueOf(lead.metric, entry));
	const subject =
		pool.subject.volume > 0 ? valueOf(lead.metric, pool.subject) : undefined;
	return {
		kind: "distribution",
		title: lead.title,
		axis: toAxis(lead.metric),
		values,
		subject,
		median: medianOr(values, 0),
	};
};

const valuesByKey = (defs: MetricDef[], entry: PoolEntry) =>
	Object.fromEntries(defs.map((def) => [def.key, valueOf(def, entry)]));

export const poolMedian = (def: MetricDef, pool: SeasonPool) =>
	medianOr(
		pool.qualified.map((entry) => valueOf(def, entry)),
		0,
	);

const buildMarket = (
	config: PositionConfig,
	pool: SeasonPool,
): ProfileMarket | undefined => {
	const entries = withSubject(pool).filter(
		(entry) => entry.salary !== undefined,
	);
	if (entries.length === 0) {
		return undefined;
	}
	const points = entries.map((entry) => ({
		pid: entry.pid,
		name: entry.name,
		salary: entry.salary!,
		values: valuesByKey(config.market, entry),
		mine: entry.mine,
		subject: entry.pid === pool.subject.pid,
	}));
	const medians = Object.fromEntries(
		config.market.map((def) => [def.key, poolMedian(def, pool)]),
	);
	return { metrics: config.market.map(toAxis), medians, points };
};

const buildKicks = (
	pos: string,
	pool: SeasonPool,
): ProfileKickBucket[] | undefined => {
	if (pos !== "K") {
		return undefined;
	}
	const league = fgBucketsOf(pool.league);
	return fgBucketsOf(pool.subject.totals).map((bucket, i) => ({
		...bucket,
		leagueRate: league[i]!.att > 0 ? league[i]!.made / league[i]!.att : 0,
	}));
};

const seasonLine = (config: PositionConfig, pool: SeasonPool) =>
	config.season.map((column) => ({
		label: column.label,
		value: formatCell(pool.subject.totals, column),
	}));

const metricGroups = (
	config: PositionConfig,
	pool: SeasonPool,
	qualified: boolean,
) =>
	visibleGroups(config.groups, isTrackedSeason(pool.league)).map(
		([name, defs]) => ({
			name,
			metrics: defs.map((def) => toMetric(def, pool, qualified)),
		}),
	);

const supportingMetrics = (
	config: PositionConfig,
	pool: SeasonPool,
	qualified: boolean,
) =>
	visibleSupporting(config.supporting, isTrackedSeason(pool.league)).map(
		(def) => toMetric(def, pool, qualified),
	);

const startsOf = (config: PositionConfig, pool: SeasonPool) =>
	config.season.some((column) => column.key === "gs")
		? (pool.subject.totals.gs ?? 0)
		: undefined;

const latestSeasonPlayed = (p: Player) =>
	p.stats.findLast((row) => !row.playoffs && (row.gp ?? 0) > 0)?.season;

export type PerformanceInput = {
	season: number;
	team: string;
	games: ProfileGames | undefined;
	market: ProfileMarket | undefined;
};

export const shapePerformance = (
	config: PositionConfig,
	pos: string,
	pool: SeasonPool,
	input: PerformanceInput,
): ProfilePerformance => {
	const qualified = pool.qualified.some((e) => e.pid === pool.subject.pid);
	const tracked = isTrackedSeason(pool.league);
	return {
		season: input.season,
		team: input.team,
		gp: pool.subject.totals.gp ?? 0,
		qualified,
		poolSize: pool.qualified.length,
		seasonLine: seasonLine(config, pool),
		groups: metricGroups(config, pool, qualified),
		supporting: supportingMetrics(config, pool, qualified),
		starts: startsOf(config, pool),
		lead:
			pool.qualified.length > 0
				? buildLead(leadFor(config, tracked), pool)
				: undefined,
		market: input.market,
		games: input.games,
		kicks: buildKicks(pos, pool),
	};
};

export const getPerformance = async (
	p: Player,
	pos: string,
): Promise<ProfilePerformance | undefined> => {
	const config = getPositionConfig(pos);
	const season = latestSeasonPlayed(p);
	if (!config || season === undefined) {
		return undefined;
	}
	const pool = await loadPool(p, season, pos, config);
	return shapePerformance(config, pos, pool, {
		season,
		team: teamsIn(p, season),
		market: buildMarket(config, pool),
		games: await getGames(
			p.pid,
			season,
			config,
			pool.subject.context,
			poolMedian(config.game, pool),
		),
	});
};
