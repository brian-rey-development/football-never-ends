import { copy, fill } from "../../copy.ts";
import { Table, Density, summarize, type Column, type Domain } from "@fne/ui";
import { GRADE_STEP } from "@fne/football";
import { helpers } from "../../util/helpers.ts";
import { EMPTY } from "../../components/domain/empty.ts";

export { statLabel } from "./labels.ts";

export type DistRow = {
	key: string;
	label: string;
	tip?: string;
	values: number[];
	domain: Domain;
	stat?: string;
};

const fmt = (value: number, row: DistRow, exact: boolean) => {
	if (!exact) {
		return String(Math.round(value / GRADE_STEP) * GRADE_STEP);
	}
	return row.stat
		? helpers.roundStat(value, row.stat)
		: String(Math.round(value));
};

const minToMaxColumn: Column<DistRow> = {
	key: "range",
	label: copy.playerStatDists.columns.minToMax,
	cell: (row) => {
		const s = summarize(row.values);
		return s
			? fill(copy.playerStatDists.range, {
					from: fmt(s.min, row, true),
					to: fmt(s.max, row, true),
				})
			: "";
	},
};

const columns = (exact: boolean): Column<DistRow>[] => [
	{
		key: "label",
		label: copy.playerStatDists.columns.measure,
		align: "left",
		cell: (row) =>
			row.tip ? <span title={row.tip}>{row.label}</span> : row.label,
	},
	{
		key: "curve",
		label: copy.playerStatDists.columns.distribution,
		tip: copy.playerStatDists.columns.distributionTip,
		align: "left",
		cell: (row) => (
			<Density
				values={row.values}
				domain={row.domain}
				label={fill(copy.playerStatDists.distributionLabel, {
					label: row.label,
				})}
			/>
		),
	},
	{
		key: "median",
		label: copy.playerStatDists.columns.median,
		cell: (row) => (
			<strong>{fmt(summarize(row.values)?.median ?? 0, row, exact)}</strong>
		),
	},
	{
		key: "middle",
		label: copy.playerStatDists.columns.middleHalf,
		cell: (row) => {
			const s = summarize(row.values);
			return s
				? fill(copy.playerStatDists.range, {
						from: fmt(s.q1, row, exact),
						to: fmt(s.q3, row, exact),
					})
				: "";
		},
	},
	...(exact ? [minToMaxColumn] : []),
];

// One row per measure, each with the league's spread drawn on its own scale. Ratings are scouted, so they come with rounded figures and no single player's extremes
export const DistTable = ({
	rows,
	exact = true,
}: {
	rows: DistRow[];
	exact?: boolean;
}) => (
	<Table
		columns={columns(exact)}
		rows={rows.filter((row) => row.values.length > 0)}
		rowKey={(row) => row.key}
		dense
		empty={EMPTY.gamesYet}
	/>
);
