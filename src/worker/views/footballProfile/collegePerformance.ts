import {
	POSITIONS,
	buildSeasonPool,
	derive,
	type PoolEntry,
	type SeasonPool,
	type ProfileGames,
	type ProfilePerformance,
	toAxis,
	type MetricContext,
	type StatTotals,
	getPositionConfig,
	type PositionConfig,
} from "@fne/football";
import type { CollegeRoster } from "@fne/college";
import type { SeasonFacts } from "../../core/college/index.ts";
import { formatCell } from "./games.ts";
import { poolMedian, shapePerformance } from "./performance.ts";
import { isTrackedSeason, leadFor } from "./tracking.ts";

type Sums = Readonly<Record<string, number>>;

export type CollegeSubject = { pid: number; name: string; ctid: number };

// One game of his program. The stats are his line and are undefined when he did not play.
export type CollegeGame = {
	week: number;
	opp: string;
	home: boolean;
	pts: number;
	oppPts: number;
	stats: Sums | undefined;
};

type NameLoader = (pids: number[]) => Promise<Map<number, string>>;

export type CollegePerformanceInput = {
	pos: string;
	subject: CollegeSubject;
	abbrev: string;
	season: number;
	facts: SeasonFacts;
	pids: number[];
	games: CollegeGame[];
	names: NameLoader;
};

const APPROX_VALUE_KEY = "av";

export const pidsAt = (roster: CollegeRoster | undefined, pos: string) =>
	roster
		? Array.from(roster.pid).filter((_, i) => POSITIONS[roster.pos[i]!] === pos)
		: [];

const entryOf = (
	pid: number,
	name: string,
	stats: Sums,
	team: Sums,
	config: PositionConfig,
): PoolEntry => {
	const totals = derive(stats);
	return {
		pid,
		name,
		mine: false,
		totals,
		context: { team: derive(team), league: {} },
		volume: config.volume(totals),
		salary: undefined,
	};
};

export const collegePool = (
	config: PositionConfig,
	subject: CollegeSubject,
	pids: number[],
	facts: SeasonFacts,
): SeasonPool => {
	const teamOf = (ctid: number) => facts.teams.get(ctid) ?? {};
	const others = pids
		.filter((pid) => pid !== subject.pid)
		.flatMap((pid) => {
			const player = facts.players.get(pid);
			if (!player) {
				return [];
			}
			const entry = entryOf(pid, "", player.stats, teamOf(player.ctid), config);
			return entry.volume > 0 ? [entry] : [];
		});
	const stats = facts.players.get(subject.pid)?.stats ?? {};
	const own = entryOf(
		subject.pid,
		subject.name,
		stats,
		teamOf(subject.ctid),
		config,
	);
	return buildSeasonPool(others, own, config.minVolumeShare);
};

const resultText = (own: number, other: number) => {
	const letter = own > other ? "W" : own < other ? "L" : "T";
	return `${letter} ${own}-${other}`;
};

export const collegeGames = (
	config: PositionConfig,
	games: CollegeGame[],
	context: MetricContext,
	reference: number,
): ProfileGames | undefined => {
	const rows = games.flatMap((game) => {
		if (!game.stats) {
			return [];
		}
		const totals: StatTotals = derive({ ...game.stats, gp: 1 });
		return [
			{
				// A program plays once a week, so the week tells its games apart
				gid: game.week,
				week: game.week,
				opp: game.opp,
				home: game.home,
				result: resultText(game.pts, game.oppPts),
				cells: config.log.map((column) => formatCell(totals, column)),
				value: config.game.value(totals, context),
			},
		];
	});
	if (rows.length === 0) {
		return undefined;
	}
	return {
		metric: toAxis(config.game),
		reference,
		columns: config.log.map((column) => column.label),
		rows,
	};
};

// Only a scatter shows names, so the other players are looked up for that and nothing else
const withNames = async (
	pool: SeasonPool,
	config: PositionConfig,
	names: NameLoader,
): Promise<SeasonPool> => {
	if (leadFor(config, isTrackedSeason(pool.league)).kind !== "scatter") {
		return pool;
	}
	const unnamed = pool.qualified.filter((e) => e.name === "").map((e) => e.pid);
	const found = await names(unnamed);
	return {
		...pool,
		qualified: pool.qualified.map((e) => ({
			...e,
			name: found.get(e.pid) ?? e.name,
		})),
	};
};

// A college player has no approximate value
const withoutApproxValue = (config: PositionConfig): PositionConfig => ({
	...config,
	season: config.season.filter((column) => column.key !== APPROX_VALUE_KEY),
});

export const getCollegePerformance = async (
	input: CollegePerformanceInput,
): Promise<ProfilePerformance | undefined> => {
	const config = getPositionConfig(input.pos);
	if (!config || input.games.length === 0) {
		return undefined;
	}
	const pool = await withNames(
		collegePool(config, input.subject, input.pids, input.facts),
		config,
		input.names,
	);
	return shapePerformance(withoutApproxValue(config), input.pos, pool, {
		season: input.season,
		team: input.abbrev,
		market: undefined,
		games: collegeGames(
			config,
			input.games,
			pool.subject.context,
			poolMedian(config.game, pool),
		),
	});
};
