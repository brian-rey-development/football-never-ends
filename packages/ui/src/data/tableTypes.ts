import type { ReactNode } from "react";

export type SortValue = number | string | undefined;

export type Align = "left" | "right" | "center";

export type SortDir = "asc" | "desc";

export type Column<Row> = {
	key: string;
	label: ReactNode;
	tip?: ReactNode;
	align?: Align;
	sortable?: boolean;
	// What the column sorts by. useColumnSort reads it, and a column with one is sortable
	sortValue?: (row: Row) => SortValue;
	// Names and ages read low to high first, most stats high to low
	ascendingFirst?: boolean;
	wrap?: boolean;
	// The column that takes the table's spare width, usually the name, so the other columns sit at the width of their content instead of spreading apart
	fill?: boolean;
	cell: (row: Row) => ReactNode;
	total?: ReactNode;
};

export type Sort = { key: string; dir: SortDir; onSort: (key: string) => void };

export type RowGroup = { key: string; label: ReactNode };
