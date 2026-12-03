import {
	PLAYER_GROUPS,
	type AnalyticsTeam,
	type PlayerGroup,
	type PlayerRow,
	type PlayersTabData,
	derive,
	toAxis,
	type StatTotals,
} from "@fne/football";
import type { Player } from "../../../common/types/player.ts";
import {
	posInSeason,
	regularRows,
	salaryInSeason,
	seasonTotals,
} from "../footballProfile/pool.ts";
import { groupMetrics, groupOf, GROUPS, type GroupDef } from "./groups.ts";
import type { SeasonData } from "./load.ts";

type Entry = { p: Player; pos: string; totals: StatTotals; volume: number };

export const qualified = <T extends { volume: number }>(
	entries: T[],
	share: number,
) => {
	const min = Math.max(0, ...entries.map((e) => e.volume)) * share;
	return entries.filter((e) => e.volume > 0 && e.volume >= min);
};

const entriesOf = (
	group: GroupDef,
	players: Player[],
	season: number,
): Entry[] =>
	players.flatMap((p) => {
		const pos = posInSeason(p, season) ?? "";
		if (!group.positions.includes(pos) || regularRows(p, season).length === 0) {
			return [];
		}
		const totals = seasonTotals(p, season);
		return [{ p, pos, totals, volume: group.volume.value(totals) }];
	});

const sumTotals = (entries: Entry[]) => {
	const acc: Record<string, number> = {};
	for (const { totals } of entries) {
		for (const [key, value] of Object.entries(totals)) {
			acc[key] = (acc[key] ?? 0) + value;
		}
	}
	return derive(acc);
};

const toRow = (
	entry: Entry,
	group: GroupDef,
	league: StatTotals,
	season: number,
	teams: AnalyticsTeam[],
): PlayerRow => {
	const tid = regularRows(entry.p, season).at(-1)?.tid ?? entry.p.tid;
	return {
		pid: entry.p.pid,
		name: `${entry.p.firstName} ${entry.p.lastName}`,
		tid,
		abbrev: teams.find((t) => t.tid === tid)?.abbrev ?? "",
		pos: entry.pos,
		age: season - entry.p.born.year,
		volume: entry.volume,
		capHit: salaryInSeason(entry.p, season),
		values: Object.fromEntries(
			groupMetrics(group).map((def) => [
				def.key,
				def.value(entry.totals, { team: {}, league }),
			]),
		),
	};
};

// Every qualified player of the group with every metric the group shows, so the tab and the comparison read the same rows
export const groupRows = (
	group: GroupDef,
	data: SeasonData,
	season: number,
) => {
	const entries = entriesOf(group, data.players, season);
	const league = sumTotals(entries);
	return qualified(entries, group.minShare).map((e) =>
		toRow(e, group, league, season, data.teams),
	);
};

export const validateGroup = (value: string | undefined): PlayerGroup =>
	PLAYER_GROUPS.find((id) => id === value) ?? "QB";

export const playersTab = (
	id: PlayerGroup,
	data: SeasonData,
	season: number,
): PlayersTabData => {
	const group = groupOf(id);
	return {
		group: group.id,
		groups: GROUPS.map((g) => ({ id: g.id, label: g.label })),
		volumeLabel: group.volume.label,
		metrics: groupMetrics(group).map(toAxis),
		x: group.x.key,
		y: group.y.key,
		bars: group.bars.map((m) => m.key),
		table: group.table.map((m) => m.key),
		rows: groupRows(group, data, season),
	};
};
