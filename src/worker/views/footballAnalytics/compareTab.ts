import { percentileRank } from "@fne/kernel";
import {
	MAX_COMPARED,
	type CompareTabData,
	type DepthBucket,
	type DepthRow,
	type PlayerGroup,
	type PlayerRow,
	toAxis,
	stat,
	type StatTotals,
} from "@fne/football";
import type { Game } from "../../../common/types/game.ts";
import type { Player } from "../../../common/types/player.ts";
import { seasonTotals } from "../footballProfile/pool.ts";
import {
	CONTEXT_KEYS,
	groupMetrics,
	groupOf,
	GROUPS,
	type GroupDef,
} from "./groups.ts";
import type { SeasonData } from "./load.ts";
import { groupRows } from "./playersTab.ts";
import { weekOfDay } from "./weeks.ts";

const PID_SEPARATOR = "-";
const DEFAULT_COUNT = 2;

const best = (rows: PlayerRow[], key: string, lowerIsBetter: boolean) =>
	rows.toSorted(
		(a, b) => (lowerIsBetter ? 1 : -1) * (a.values[key]! - b.values[key]!),
	)[0];

const defaults = (
	rows: PlayerRow[],
	tid: number,
	key: string,
	lowerIsBetter: boolean,
) => {
	const own = rows
		.filter((r) => r.tid === tid)
		.toSorted((a, b) => b.volume - a.volume)[0];
	const picked = own ? [own.pid] : [];
	while (picked.length < Math.min(DEFAULT_COUNT, rows.length)) {
		picked.push(
			best(
				rows.filter((r) => !picked.includes(r.pid)),
				key,
				lowerIsBetter,
			)!.pid,
		);
	}
	return picked;
};

export const pickSelected = (
	param: string | undefined,
	rows: PlayerRow[],
	tid: number,
	key: string,
	lowerIsBetter = false,
) => {
	const known = new Set(rows.map((r) => r.pid));
	const asked = [
		...new Set(
			(param ?? "")
				.split(PID_SEPARATOR)
				.filter((part) => part !== "")
				.map(Number),
		),
	].filter((pid) => known.has(pid));
	return asked.length > 0
		? asked.slice(0, MAX_COMPARED)
		: defaults(rows, tid, key, lowerIsBetter);
};

type GameLine = StatTotals & { pid: number };

const lineOf = (game: Game, pid: number) => {
	for (const side of game.teams) {
		const found = (side.players as GameLine[]).find((p) => p.pid === pid);
		if (found) {
			return { line: found, team: side as StatTotals };
		}
	}
	return undefined;
};

const weekValues = (
	group: GroupDef,
	games: Game[],
	weeks: Map<number, number>,
	pid: number,
) => {
	const values: (number | undefined)[] = Array.from(
		{ length: weeks.size },
		() => undefined,
	);
	for (const game of games) {
		const week = game.playoffs ? undefined : weeks.get(game.day ?? 0);
		const found = week === undefined ? undefined : lineOf(game, pid);
		// A tracked metric read from a game saved before tracking falls back to another formula, so that week stays blank
		const readable =
			group.y.tracked !== true || game.matchSummary !== undefined;
		if (
			found &&
			week !== undefined &&
			readable &&
			group.volume.value(found.line) > 0
		) {
			values[week - 1] = group.y.value(found.line, {
				team: found.team,
				league: {},
			});
		}
	}
	return values;
};

const DEPTHS = [
	{ key: "Sh", label: "Under 10 air yards" },
	{ key: "Md", label: "10 to 19 air yards" },
	{ key: "Dp", label: "20 or more air yards" },
];

const ratio = (num: number, den: number) => (den > 0 ? num / den : 0);

const depthOf = (p: Player, season: number): DepthRow => {
	const t = seasonTotals(p, season);
	const buckets: DepthBucket[] = DEPTHS.map(({ key, label }) => {
		const att = stat(t, `pss${key}Trk`);
		return {
			key,
			label,
			att,
			cmpPct: ratio(stat(t, `pss${key}Cmp`), att),
			epa: ratio(stat(t, `pss${key}Epa`), att),
		};
	});
	const q4Dropbacks = stat(t, "drbQ4");
	return {
		pid: p.pid,
		buckets,
		q4Dropbacks,
		q4Epa: ratio(stat(t, "drbQ4Epa"), q4Dropbacks),
	};
};

const percentilesOf = (group: GroupDef, rows: PlayerRow[], pid: number) => {
	const row = rows.find((r) => r.pid === pid)!;
	return Object.fromEntries(
		group.table
			.filter((def) => !CONTEXT_KEYS.has(def.key))
			.map((def) => [
				def.key,
				percentileRank(
					row.values[def.key]!,
					rows.map((r) => r.values[def.key]!),
					{ lowerIsBetter: def.lowerIsBetter === true },
				) ?? Number.NaN,
			]),
	);
};

type CompareInput = {
	id: PlayerGroup;
	pids: string | undefined;
	tid: number;
	season: number;
	data: SeasonData;
};

export const compareTab = ({
	id,
	pids,
	tid,
	season,
	data,
}: CompareInput): CompareTabData => {
	const group = groupOf(id);
	const rows = groupRows(group, data, season);
	const selected = pickSelected(
		pids,
		rows,
		tid,
		group.y.key,
		group.y.lowerIsBetter === true,
	);
	const weeks = weekOfDay(data.games);
	const players = selected.map((pid) =>
		data.players.find((p) => p.pid === pid)!,
	);
	return {
		group: group.id,
		groups: GROUPS.map((g) => ({ id: g.id, label: g.label })),
		volumeLabel: group.volume.label,
		metrics: groupMetrics(group).map(toAxis),
		key: group.y.key,
		table: group.table.map((m) => m.key),
		context: group.table
			.filter((m) => CONTEXT_KEYS.has(m.key))
			.map((m) => m.key),
		rows,
		selected,
		percentiles: Object.fromEntries(
			selected.map((pid) => [pid, percentilesOf(group, rows, pid)]),
		),
		weeks: [...weeks.values()],
		byWeek: selected.map((pid) => ({
			pid,
			values: weekValues(group, data.games, weeks, pid),
		})),
		depth:
			group.id === "QB" ? players.map((p) => depthOf(p, season)) : undefined,
	};
};
