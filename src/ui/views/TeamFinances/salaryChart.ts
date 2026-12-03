import type { StackSeries, StackedColumn } from "@fne/ui";
import { copy } from "../../copy.ts";

export type SalaryContract = {
	pos: string;
	released: boolean;
	amounts: number[];
};

type GroupKey = "qb" | "ol" | "defense" | "other" | "dead";

const DEFENSE = new Set(["DL", "LB", "CB", "S"]);

const GROUPS: readonly StackSeries[] = [
	{ key: "qb", label: copy.teamFinances.salaries.groups.qb, tone: "accent" },
	{ key: "ol", label: copy.teamFinances.salaries.groups.ol, tone: "ink" },
	{
		key: "defense",
		label: copy.teamFinances.salaries.groups.defense,
		tone: "grey",
	},
	{
		key: "other",
		label: copy.teamFinances.salaries.groups.other,
		tone: "light",
	},
	{
		key: "dead",
		label: copy.teamFinances.salaries.groups.dead,
		tone: "worse",
	},
];

export const groupOf = (pos: string, released: boolean): GroupKey => {
	if (released) {
		return "dead";
	}
	if (pos === "QB") {
		return "qb";
	}
	if (pos === "OL") {
		return "ol";
	}
	return DEFENSE.has(pos) ? "defense" : "other";
};

const totalOf = (
	contracts: readonly SalaryContract[],
	season: number,
	group: string,
) =>
	contracts
		.filter((c) => groupOf(c.pos, c.released) === group)
		.reduce((sum, c) => sum + (c.amounts[season] ?? 0), 0);

// Seasons nobody is paid in are left out, and so is a group with no money in any season, so the key names only what the bars show
export const salaryChart = (
	contracts: readonly SalaryContract[],
	seasons: readonly number[],
): { columns: StackedColumn[]; series: StackSeries[] } => {
	const all = seasons.map((season, index) => ({
		key: String(season),
		label: String(season),
		segments: GROUPS.map(({ key }) => ({
			key,
			value: totalOf(contracts, index, key),
		})),
	}));
	const columns = all.filter((column) =>
		column.segments.some((segment) => segment.value > 0),
	);
	const series = GROUPS.filter((group) =>
		columns.some((column) =>
			column.segments.some((s) => s.key === group.key && s.value > 0),
		),
	);
	return { columns, series: [...series] };
};
