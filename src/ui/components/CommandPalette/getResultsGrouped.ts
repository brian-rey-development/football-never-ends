import type { LocalStateUI } from "../../../common/types/ui.ts";
import { getResultsGroupedDefault } from "./defaultResults.tsx";
import { getResultsGroupedLeagues } from "./leagueResults.ts";
import { getResultsGroupedPlayers } from "./playerResults.ts";
import { getResultsGroupedTeams } from "./teamResults.ts";
import type { Mode, ResultGroup } from "./types.ts";

export type ResultsState = {
	resultsGrouped: ResultGroup[];
	count: number;

	// So we know "this set of results is from this searchText", to optimize rendering
	searchText: string;
};

export type ResultsParams = {
	challengeNoRatings: LocalStateUI["challengeNoRatings"];
	godMode: boolean;
	hideDisabledTeams: LocalStateUI["hideDisabledTeams"];
	inLeague: boolean;
	mode: Mode | undefined;
	onHide: () => void;
	playMenuOptions: LocalStateUI["playMenuOptions"];
	searchText: string;
	teamInfoCache: LocalStateUI["teamInfoCache"];
};

const getGroups = ({
	challengeNoRatings,
	godMode,
	hideDisabledTeams,
	inLeague,
	mode,
	onHide,
	playMenuOptions,
	searchText,
	teamInfoCache,
}: ResultsParams): ResultGroup[] | Promise<ResultGroup[]> => {
	if (mode?.key === "/") {
		return getResultsGroupedTeams({
			hideDisabledTeams,
			onHide,
			searchText,
			teamInfoCache,
		});
	}
	if (mode?.key === "!") {
		return getResultsGroupedLeagues({ onHide, searchText });
	}
	if (mode?.key === "@") {
		return getResultsGroupedPlayers({
			challengeNoRatings,
			onHide,
			searchText,
		});
	}
	return getResultsGroupedDefault({
		godMode,
		inLeague,
		onHide,
		playMenuOptions,
		searchText,
	});
};

export const getResultsGrouped = async (
	params: ResultsParams,
): Promise<ResultsState> => {
	const resultsGrouped = await getGroups(params);

	let count = 0;
	for (const group of resultsGrouped) {
		count += group.results.length;
	}

	return {
		resultsGrouped,
		count,
		searchText: params.searchText,
	};
};
