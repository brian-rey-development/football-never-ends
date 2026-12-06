import { useState } from "react";
import { useColumnSort, usePages, type Column, type SortState } from "@fne/ui";

export const PAGE_SIZE = 50;

// A search box only earns its place once the list needs a second page
export const useNotesList = <Row>({
	rows,
	columns,
	searchText,
	initialSort,
}: {
	rows: readonly Row[];
	columns: readonly Column<Row>[];
	searchText: (row: Row) => string;
	initialSort: SortState;
}) => {
	const [search, setSearch] = useState("");
	const query = search.trim().toLowerCase();
	const matching = query
		? rows.filter((row) => searchText(row).toLowerCase().includes(query))
		: rows;
	const { sort, rows: sorted } = useColumnSort(matching, columns, initialSort);
	const { shown, pager } = usePages(sorted, PAGE_SIZE, query);
	return {
		search,
		setSearch,
		searchable: rows.length > PAGE_SIZE,
		sort,
		shown,
		pager,
		total: rows.length,
	};
};
