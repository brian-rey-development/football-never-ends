import { useMemo } from "react";
import { getCols } from "../../util/getCols.ts";
import { useLocal } from "../../util/local.ts";
import { buildPlayerRows, type RowsContext } from "./buildRows.tsx";
import { DEFAULT_COLS, getUniqueColumns } from "./columns.ts";
import type { usePlayerFetch } from "./useAdvancedPlayerSearch.ts";

type Rendered = ReturnType<typeof usePlayerFetch>["rendered"];

const isCurrentSeasonOnly = (rendered: Rendered, currentSeason: number) =>
	rendered.seasonStart === rendered.seasonEnd &&
	rendered.seasonStart === currentSeason;

export const useResultTable = (
	rendered: Rendered,
	playoffs: RowsContext["playoffs"],
) => {
	const { challengeNoRatings, season: currentSeason } = useLocal([
		"challengeNoRatings",
		"season",
	]);

	const { uniqueColFiltersWithInfo, uniqueStatTypeInfos } = useMemo(
		() => getUniqueColumns(rendered.filters, rendered.showStatTypes),
		[rendered.filters, rendered.showStatTypes],
	);

	const cols = getCols([
		...DEFAULT_COLS,
		...uniqueColFiltersWithInfo.map((filter) => filter.info.colKey),
		...uniqueStatTypeInfos.map((row) => row.colKey),
	]);

	const currentSeasonOnly = isCurrentSeasonOnly(rendered, currentSeason);

	// useMemo because this is slow, don't want to run it on every unrelated state change
	const rows = useMemo(
		() =>
			buildPlayerRows(rendered.players, {
				challengeNoRatings,
				currentSeasonOnly,
				playoffs,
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
			playoffs,
			rendered.players,
			rendered.singleSeason,
			rendered.statType,
			uniqueColFiltersWithInfo,
			uniqueStatTypeInfos,
		],
	);

	return { cols, rows };
};
