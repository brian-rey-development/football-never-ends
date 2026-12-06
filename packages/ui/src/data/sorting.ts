import { useId } from "react";
import { useViewState } from "../state/viewState.ts";
import type { Column, Sort, SortDir, SortValue } from "./tableTypes.ts";

export type SortState = { key: string; dir: SortDir };

const NONE: ReadonlySet<string> = new Set();

const compareValues = (a: number | string, b: number | string) =>
	typeof a === "number" && typeof b === "number"
		? a - b
		: String(a).localeCompare(String(b));

const missingLast = (a: SortValue, b: SortValue) =>
	Number(a === undefined) - Number(b === undefined);

// Missing values sink to the bottom in both directions, so an unknown rating never tops a list
export const sortRows = <Row>(
	rows: readonly Row[],
	sort: SortState,
	value: (row: Row, key: string) => SortValue,
) => {
	const sign = sort.dir === "asc" ? 1 : -1;
	return rows.toSorted((a, b) => {
		const va = value(a, sort.key);
		const vb = value(b, sort.key);
		return va === undefined || vb === undefined
			? missingLast(va, vb)
			: sign * compareValues(va, vb);
	});
};

const nextSort = (
	current: SortState,
	key: string,
	ascendingFirst: ReadonlySet<string>,
): SortState =>
	current.key === key
		? { key, dir: current.dir === "asc" ? "desc" : "asc" }
		: { key, dir: ascendingFirst.has(key) ? "asc" : "desc" };

// Clicking the sorted column flips it. A new column starts high to low, except columns where low comes first, such as names and ages. The order survives leaving the screen and coming back; name tells two tables of one screen apart when their place on the page can change
export const useSort = (
	initial: SortState,
	ascendingFirst: ReadonlySet<string> = NONE,
	name?: string,
): Sort => {
	const id = useId();
	const [state, setState] = useViewState(`sort:${name ?? id}`, initial);
	return {
		...state,
		onSort: (key) => setState((cur) => nextSort(cur, key, ascendingFirst)),
	};
};

// Sort state and sorted rows from the columns themselves, so a view never keeps a separate table of sort values
export const useColumnSort = <Row>(
	rows: readonly Row[],
	columns: readonly Column<Row>[],
	initial: SortState,
	name?: string,
) => {
	const ascendingFirst = new Set(
		columns.filter((col) => col.ascendingFirst).map((col) => col.key),
	);
	const sort = useSort(initial, ascendingFirst, name);
	const column = columns.find((col) => col.key === sort.key);
	return {
		sort,
		rows: column?.sortValue
			? sortRows(rows, sort, (row) => column.sortValue?.(row))
			: [...rows],
	};
};
