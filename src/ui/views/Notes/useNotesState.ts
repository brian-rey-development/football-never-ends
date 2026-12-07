import { useColumnSort, usePages, type Column, type SortState } from "@fne/ui";

const PAGE_SIZE = 50;

export const useNotesList = <Row>({
	rows,
	columns,
	query,
	searchText,
	initialSort,
}: {
	rows: readonly Row[];
	columns: readonly Column<Row>[];
	query: string;
	searchText: (row: Row) => string;
	initialSort: SortState;
}) => {
	const terms = query.trim().toLowerCase();
	const matching = terms
		? rows.filter((row) => searchText(row).toLowerCase().includes(terms))
		: rows;
	const { sort, rows: sorted } = useColumnSort(
		matching,
		columns,
		initialSort,
		"notes",
	);
	const { shown, pager } = usePages(sorted, PAGE_SIZE, terms, "notes");
	return { sort, shown, pager, matching: matching.length, total: rows.length };
};
