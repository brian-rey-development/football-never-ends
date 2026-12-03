import {
	allFilters,
	getExtraStatTypeKeys,
	type AdvancedPlayerSearchFilter,
} from "../../../common/advancedPlayerSearch.ts";
import { getFilterInfo } from "./filterEditing.ts";

export const DEFAULT_COLS = [
	"Name",
	"Pos",
	"Team",
	"Age",
	"Contract",
	"Exp",
	"Season",
	"Ovr",
	"Pot",
];

type FilterInfo = ReturnType<typeof getFilterInfo>;

const statTypeInfos = (statType: string): FilterInfo[] => {
	const keys = getExtraStatTypeKeys([statType]);
	if (statType === "bio") {
		return keys.attrs.map((key) => allFilters.bio!.options[key]!);
	}
	if (statType === "ratings") {
		return keys.ratings.map((key) => allFilters.ratings!.options[key]!);
	}
	return keys.stats.map((key) => allFilters[statType]!.options[key]!);
};

const takeUnseen = <T>(
	rows: T[],
	seenCols: Set<string>,
	getColKey: (row: T) => string,
) =>
	rows.filter((row) => {
		const colKey = getColKey(row);
		if (seenCols.has(colKey)) {
			return false;
		}
		seenCols.add(colKey);
		return true;
	});

export const getUniqueColumns = (
	filters: AdvancedPlayerSearchFilter[],
	showStatTypes: string[],
) => {
	const renderedFiltersWithInfos = filters
		.map((filter) => {
			const info = getFilterInfo(filter.category, filter.key);
			return {
				filter,
				info,
			};
		})
		.filter((row) => !!row.info);

	const seenCols = new Set(DEFAULT_COLS);
	const uniqueColFiltersWithInfo = takeUnseen(
		renderedFiltersWithInfos,
		seenCols,
		(filter) => filter.info.colKey,
	);

	// Process these after filters, so filter cols get shown first
	const uniqueStatTypeInfos = takeUnseen(
		showStatTypes.flatMap(statTypeInfos),
		seenCols,
		(row) => row.colKey,
	);

	return { uniqueColFiltersWithInfo, uniqueStatTypeInfos };
};
