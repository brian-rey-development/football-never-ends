import type { ClassValue } from "clsx";
import type { CSSProperties, ReactNode, RefCallback } from "react";
import type { Col, SortOrder, SuperCol } from "../../../common/types/table.ts";

export type SortBy = [number, SortOrder];

type Season = number | "career";

type MetadataByType = {
	league: {
		type: "league";
		lid: number;
	};
	player: {
		type: "player";
		pid: number;
		season:
			| Season
			| {
					// Use this to specify different seasons for different actions
					compare?: Season;
					export?: Season;
					default: Season;
			  };
		playoffs: "playoffs" | "regularSeason" | "combined";
	};
	row: {
		type: "row";
	};
};

// undefined means no metadata
export type MetadataType = keyof MetadataByType | undefined;

export type DataTableRowMetadata<
	Type extends MetadataType = NonNullable<MetadataType>,
> = Type extends keyof MetadataByType ? MetadataByType[Type] : undefined;

export type DataTablePrimitive = string | number | boolean | null | undefined;

// undefined means no value - sorted below everything else for number sortType (see getSortVal), and "" for searching
type DataTableSortSearchValue = string | number | undefined;

type DataTableCellCommon = {
	classNames?: ClassValue;
	exportValue?: string | number;
	header?: boolean;
	style?: CSSProperties;
	title?: string;
	colSpanToEnd?: boolean; // Maybe dangerous unless disableSort
};

// A React element can't be sorted/searched directly, so sortValue/searchValue are required - use undefined for cells that should not be sortable/searchable, like buttons.
type DataTableWrappedCell = DataTableCellCommon & {
	value: ReactNode;
	searchValue: DataTableSortSearchValue;
	sortValue: DataTableSortSearchValue;
};

// A primitive value can be used directly for sorting/searching, so sortValue/searchValue are optional overrides.
export type DataTableCell =
	| DataTablePrimitive
	| (DataTableCellCommon & {
			value: DataTablePrimitive;
			searchValue?: DataTableSortSearchValue;
			sortValue?: DataTableSortSearchValue;
	  })
	| DataTableWrappedCell;

// Type is the type of metadata in this row, or undefined (the default) for no metadata. All rows in a table must have the same type, although some rows having no metadata is fine (such as drafted players during draft).
export type DataTableRow<Type extends MetadataType = undefined> = {
	key: number | string;
	data: DataTableCell[];
	classNames?:
		| ClassValue
		| ((args: {
				isDragged: boolean;
				isFiltered: boolean;
				sortBys: SortBy[] | undefined;
		  }) => ClassValue);
	metadata?: DataTableRowMetadata<Type>;
	rowLabel?: ReactNode;
};

export type StickyCols = 0 | 1 | 2 | 3;

// Add 1 to the StickyCols setting
export type StickyColsPlusCheckboxes = StickyCols | 4;

type DataTableHandle = {
	setFilters: (filters: string[], enableFilters: boolean) => void;
	getEnableFilters: () => boolean;
	getFilters: () => string[];
};

// Type is inferred only from rows, and then NoInfer means everything else has to match that
export type Props<Type extends MetadataType = undefined> = {
	className?: string;
	classNameWrapper?: string;
	clickable?: boolean;
	cols: Col[];
	defaultSort: SortBy | "disableSort";
	disableSettingsCache?: boolean;
	defaultStickyCols?: StickyCols;
	extraBulkActions?: BulkAction<NoInfer<Type>>[];
	footer?: FooterRow | FooterRow[];
	hideAllControls?: boolean; // When ReactNode, display as a title above the table
	hideHeader?: boolean;
	hideMenuToo?: boolean;
	name: string;
	nonfluid?: boolean;
	pagination?: boolean;
	rankCol?: number;
	ref?: RefCallback<DataTableHandle>;
	rows: DataTableRow<Type>[];
	showRowLabels?: boolean;
	small?: boolean;
	sortableRows?: {
		disableRow?: DisableRow;
		highlightHandle?: HighlightHandle;
		onChange: (a: { oldIndex: number; newIndex: number }) => void;
		onSwap: (index1: number, index2: number) => void;
	};
	stickyHeader?: boolean;
	striped?: boolean;
	style?: CSSProperties;
	superCols?: SuperCol[];
	title?: ReactNode;

	// Pass this to control selectedRows from outside of this component (like if you want to have a button external to the table that does something with selected players). Otherwise, leave this undefined.
	controlledSelectedRows?: SelectedRows<NoInfer<Type>>;
	alwaysShowBulkSelectRows?: boolean; // Often used along with controlledSelectedRows,
	disableBulkSelectKeys?: Set<DataTableRow["key"]>;
};

type Key = DataTableRow["key"];

export type SelectedRows<Type extends MetadataType = undefined> = {
	// These are methods rather than function properties so that SelectedRows with a specific type of metadata can be passed to the internal parts of DataTable that work with any type of metadata
	clear(): void;
	delete(key: Key): void;
	deleteAll(keys: Iterable<Key>): void;
	map: Map<Key, DataTableRowMetadata<Type>>;
	toggle(key: Key, metadata: DataTableRowMetadata<Type>): void;
	setAll(records: { key: Key; metadata: DataTableRowMetadata<Type> }[]): void;
};

export type BulkAction<Type extends MetadataType = undefined> = {
	godMode?: boolean;
	onClick: (selectedRows: SelectedRows<Type>) => void | Promise<unknown>;
	text: ReactNode;
	textLong?: ReactNode;
};

export type DisableRow = (index: number) => boolean;

export type HighlightHandle = (a: {
	index: number;
	row: DataTableRow<MetadataType>;
}) => boolean;

export type FooterCell = {
	value: ReactNode;
	classNames?: ClassValue;

	// Spans the following columns, if they are displayed right after this one and it doesn't cross from sticky to non-sticky columns. Their values in data are ignored.
	colspan?: number;
};

export type FooterElement = ReactNode | FooterCell;

export type FooterRow = {
	classNames?: ClassValue;
	data: FooterElement[];
};
