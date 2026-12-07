import type { ReactNode } from "react";
import {
	Table,
	Select,
	usePages,
	useColumnSort,
	useViewState,
	type Column,
} from "@fne/ui";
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

// The player whose side sheet is open, kept with the route so coming back to the list finds the same sheet
export const useOpenPlayer = () =>
	useViewState<number | undefined>("open", undefined);

type Inspecting<Row> = {
	open: number | undefined;
	onOpen: (pid: number | undefined) => void;
	name: (row: Row) => string;
};

// A player list sorted by any column, best ability first, that opens on its top rows and grows on request. Its sort and page survive leaving the screen, and a row can open a player in the side sheet beside a quiet action of its own
export const useMarketTable = <Row extends { pid: number }>({
	players,
	columns,
	empty,
	initialSort = "ovr",
	initialDir,
	resetKey,
	name,
	inspect,
	rowActions,
}: {
	players: Row[];
	columns: RankedColumn<Row>[];
	empty: ReactNode;
	initialSort?: string;
	initialDir?: "asc" | "desc";
	resetKey?: string;
	name?: string;
	inspect?: Inspecting<Row>;
	rowActions?: (row: Row) => ReactNode;
}) => {
	const { sort, rows } = useColumnSort(
		players,
		columns,
		{
			key: initialSort,
			dir: initialDir ?? firstDirOf(columns, initialSort),
		},
		name,
	);
	const { shown, pager } = usePages(rows, PAGE_SIZE, resetKey, name);
	const table = (
		<>
			<Table
				columns={columns}
				rows={shown}
				rowKey={(p) => p.pid}
				sort={sort}
				empty={empty}
				inspect={
					inspect && {
						isOpen: (row) => row.pid === inspect.open,
						onInspect: (row) => inspect.onOpen(row.pid),
						name: inspect.name,
					}
				}
				rowActions={rowActions}
			/>
			{pager}
		</>
	);
	return { table, total: rows.length };
};
