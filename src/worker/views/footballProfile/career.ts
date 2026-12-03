import {
	formatProfileValue,
	type ProfileTable,
	derive,
	type MetricDef,
	type StatTotals,
	type Column,
	type PositionConfig,
} from "@fne/football";
import type { Player } from "../../../common/types/player.ts";
import g from "../../util/g.ts";
import { formatCell } from "./games.ts";
import { seasonTotals, teamsIn } from "./pool.ts";
const NO_CONTEXT = { team: {}, league: {} };

type Cells = (t: StatTotals) => string[];

export const playedSeasons = (p: Player) => [
	...new Set(
		p.stats
			.filter((row) => !row.playoffs && (row.gp ?? 0) > 0)
			.map((row) => row.season),
	),
];

export const careerTotals = (seasons: StatTotals[]) => {
	const total: Record<string, number> = {};
	for (const t of seasons) {
		for (const [key, value] of Object.entries(t)) {
			total[key] = (total[key] ?? 0) + value;
		}
	}
	return derive(total);
};

const buildTable = (
	p: Player,
	columns: ProfileTable["columns"],
	cells: Cells,
): ProfileTable | undefined => {
	const seasons = playedSeasons(p);
	if (seasons.length === 0) {
		return undefined;
	}
	const totals = seasons.map((season) => seasonTotals(p, season));
	const rows = seasons.map((season, i) => ({
		season,
		team: teamsIn(p, season),
		cells: cells(totals[i]!),
		current: season === g.get("season"),
	}));
	return {
		columns,
		rows,
		total: seasons.length > 1 ? cells(careerTotals(totals)) : undefined,
	};
};

const columnCells =
	(columns: Column[]): Cells =>
	(t) =>
		columns.map((column) => formatCell(t, column));

export const metricCells =
	(defs: MetricDef[]): Cells =>
	(t) =>
		defs.map((def) => formatProfileValue(def.value(t, NO_CONTEXT), def.format));

export const getCareer = (p: Player, config: PositionConfig) =>
	buildTable(
		p,
		config.career.map((c) => ({ label: c.label, title: c.label })),
		columnCells(config.career),
	);
