import type { ReactNode } from "react";
import { Table, Select, usePages, useColumnSort, type Column } from "@fne/ui";
import { copy } from "../../copy.ts";
import { ALL_POSITIONS } from "./model.ts";

const PAGE_SIZE = 50;

export const PositionSelect = ({
	value,
	onChange,
	positions,
}: {
	value: string;
	onChange: (pos: string) => void;
	positions: string[];
}) => (
	<Select
		aria-label={copy.market.positionFilter.label}
		value={value}
		onChange={(e) => onChange(e.target.value)}
	>
		<option value={ALL_POSITIONS}>{copy.market.positionFilter.all}</option>
		{positions.map((pos) => (
			<option key={pos} value={pos}>
				{pos}
			</option>
		))}
	</Select>
);

export type RankedColumn<Row> = Column<Row>;

const firstDirOf = <Row,>(columns: readonly Column<Row>[], key: string) =>
	columns.find((col) => col.key === key)?.ascendingFirst ? "asc" : "desc";

// A player list sorted by any column, best ability first, that opens on its top rows and grows on request
export const useMarketTable = <Row extends { pid: number }>({
	players,
	columns,
	empty,
	initialSort = "ovr",
	initialDir,
	resetKey,
}: {
	players: Row[];
	columns: RankedColumn<Row>[];
	empty: ReactNode;
	initialSort?: string;
	initialDir?: "asc" | "desc";
	resetKey?: string;
}) => {
	const { sort, rows } = useColumnSort(players, columns, {
		key: initialSort,
		dir: initialDir ?? firstDirOf(columns, initialSort),
	});
	const { shown, pager } = usePages(rows, PAGE_SIZE, resetKey);
	const table = (
		<>
			<Table
				columns={columns}
				rows={shown}
				rowKey={(p) => p.pid}
				sort={sort}
				empty={empty}
			/>
			{pager}
		</>
	);
	return { table };
};
