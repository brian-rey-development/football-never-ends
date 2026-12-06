import clsx from "clsx";
import type { ReactNode } from "react";
import { Text } from "../text/Text.tsx";

export type StatColumn = { key: string; label: ReactNode };

export type StatRow = {
	key: string | number;
	lead: ReactNode;
	cells: readonly ReactNode[];
};

type StatTableProps = {
	first: string;
	columns: readonly StatColumn[];
	rows: readonly StatRow[];
	players?: boolean;
};

const StatLine = ({
	columns,
	row,
}: {
	columns: readonly StatColumn[];
	row: StatRow;
}) => (
	<tr>
		<td className="ds-left">{row.lead}</td>
		{row.cells.map((cell, i) => (
			<td key={columns[i]?.key ?? i}>{cell}</td>
		))}
	</tr>
);

const StatHead = ({
	first,
	columns,
}: Pick<StatTableProps, "first" | "columns">) => (
	<thead>
		<tr>
			<th className="ds-left">{first}</th>
			{columns.map((column) => (
				<th key={column.key}>{column.label}</th>
			))}
		</tr>
	</thead>
);

// A table of match stats with a left name column, in the plain style of the match center. Player tables add the portrait spacing
export const StatTable = ({
	first,
	columns,
	rows,
	players,
}: StatTableProps) => (
	<div className="ds-table-wrap">
		<table className={clsx("ds-table", players && "mc-players")}>
			<StatHead first={first} columns={columns} />
			<tbody>
				{rows.map((row) => (
					<StatLine key={row.key} columns={columns} row={row} />
				))}
			</tbody>
		</table>
	</div>
);

// A player in the first cell of a stat table, with the portrait, the name as a link and the position
export const PlayerCell = ({
	avatar,
	href,
	name,
	pos,
}: {
	avatar: ReactNode;
	href: string;
	name: string;
	pos: string;
}) => (
	<span className="mc-who">
		{avatar}
		<a href={href}>{name}</a>
		<Text tone="muted" as="small">
			{pos}
		</Text>
	</span>
);
