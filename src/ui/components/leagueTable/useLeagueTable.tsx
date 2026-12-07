import type { ReactNode } from "react";
import {
	Table,
	useColumnChoice,
	useColumnSort,
	usePages,
	type Column,
	type SortState,
} from "@fne/ui";
import { copy } from "../../copy.ts";

const PAGE_SIZE = 50;
const RANK_KEY = "place";

type TableExtras<Row> = Pick<
	Parameters<typeof Table<Row>>[0],
	| "isSubject"
	| "groupOf"
	| "selection"
	| "inspect"
	| "check"
	| "rowActions"
	| "hideEmptyColumns"
>;

export type LeagueTableOptions<Row> = TableExtras<Row> & {
	// Names the table's sort, page and column choice, so two tables of one screen never share them
	name: string;
	columns: Column<Row>[];
	rows: readonly Row[];
	rowKey: (row: Row) => string | number;
	initialSort: SortState;
	pageSize?: number;
	// A filter that can keep the row count the same passes its value, so the list starts again from page one
	resetKey?: string;
	// Adds a first column with each row's place in the current sort
	rank?: boolean;
	// Opts a wide table into the Columns popover. Columns named in hidden start off
	configurable?: boolean;
	hidden?: readonly string[];
	// Drops a column nothing shows in, such as a cost only known for some teams
	hideEmptyColumns?: boolean;
	empty?: ReactNode;
};

const rankColumn = <Row,>(
	places: Map<string | number, number>,
	rowKey: (row: Row) => string | number,
): Column<Row> => ({
	key: RANK_KEY,
	label: copy.leagueTable.rank,
	tip: copy.leagueTable.rankTip,
	cell: (row) => places.get(rowKey(row)),
});

// The one table every league list uses: its sort, page and column choice survive leaving the screen, long lists page at 50 rows, and a first column can number the rows by the current sort. Returns the table with its pager to put in a flush panel, the two apart for a pane that keeps its pager at the foot, and the Columns control for the filter bar
export const useLeagueTable = <Row,>({
	name,
	columns,
	rows,
	rowKey,
	initialSort,
	pageSize = PAGE_SIZE,
	resetKey,
	rank,
	configurable,
	hidden,
	hideEmptyColumns,
	empty,
	...extras
}: LeagueTableOptions<Row>) => {
	const choice = useColumnChoice(columns, { name, hidden });
	const picked = configurable ? choice.columns : columns;
	const { sort, rows: sorted } = useColumnSort(rows, picked, initialSort, name);
	const { shown, pager } = usePages(sorted, pageSize, resetKey, name);
	const places = new Map(sorted.map((row, i) => [rowKey(row), i + 1]));
	const table = (
		<Table
			{...extras}
			columns={rank ? [rankColumn(places, rowKey), ...picked] : picked}
			rows={shown}
			rowKey={rowKey}
			sort={sort}
			dense
			hideEmptyColumns={hideEmptyColumns}
			empty={empty}
		/>
	);
	const body = (
		<>
			{table}
			{pager}
		</>
	);
	return {
		body,
		table,
		pager,
		control: configurable ? choice.control : undefined,
		count: sorted.length,
	};
};
