import { createContext } from "react";
import type { MetadataType, Props, SelectedRows, SortBy } from "./types.ts";

type DataTableContextValue = {
	highlightCols: number[];
	isFiltered: boolean;
	selectedRows: SelectedRows<MetadataType>;
	showBulkSelectCheckboxes: boolean;
	showRowLabels: boolean | undefined;
	sortBys: SortBy[] | undefined;
} & Pick<Props, "clickable" | "disableBulkSelectKeys">;

export const DataTableContext = createContext<DataTableContextValue>(
	// Always provided by the table before any row renders
	{} as DataTableContextValue,
);
