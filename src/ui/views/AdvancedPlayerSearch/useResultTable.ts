import { useMemo } from "react";
import { useLocal } from "../../util/local.ts";
import { resultColumns, type ResultRow } from "./columns.tsx";
import { DEFAULT_COLS, getUniqueColumns } from "./extraColumns.ts";
import type { SearchRun } from "./useAdvancedPlayerSearch.ts";

const isCurrentSeasonOnly = (rendered: SearchRun, currentSeason: number) =>
	rendered.seasonStart === rendered.seasonEnd &&
	rendered.seasonStart === currentSeason;

const FALLBACK_SORT = "Ovr";

export const useResultTable = (rendered: SearchRun) => {
	const { challengeNoRatings, season } = useLocal([
		"challengeNoRatings",
		"season",
	]);
	const { uniqueColFiltersWithInfo, uniqueStatTypeInfos } = useMemo(
		() => getUniqueColumns(rendered.filters, rendered.showStatTypes),
		[rendered.filters, rendered.showStatTypes],
	);
	const currentSeasonOnly = isCurrentSeasonOnly(rendered, season);

	const columns = useMemo(
		() =>
			resultColumns({
				challengeNoRatings,
				currentSeasonOnly,
				singleSeason: rendered.singleSeason,
				statType: rendered.statType,
				extraInfos: [
					...uniqueColFiltersWithInfo.map((row) => row.info),
					...uniqueStatTypeInfos,
				],
			}),
		[
			challengeNoRatings,
			currentSeasonOnly,
			rendered.singleSeason,
			rendered.statType,
			uniqueColFiltersWithInfo,
			uniqueStatTypeInfos,
		],
	);

	const rows = useMemo<ResultRow[] | undefined>(
		() => rendered.players?.map((player, index) => ({ index, player })),
		[rendered.players],
	);

	const firstExtra = columns[DEFAULT_COLS.length]?.key ?? FALLBACK_SORT;
	return { columns, rows, initialSort: firstExtra };
};
