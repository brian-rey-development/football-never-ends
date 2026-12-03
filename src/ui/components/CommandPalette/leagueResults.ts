import { matchSorter } from "match-sorter";
import type { MenuItemLink } from "../../../common/types/ui.ts";
import { orderBy } from "../../../common/utils.ts";
import { menuItems } from "../../util/menuItems.tsx";
import { relativeTime } from "../../util/relativeTime.ts";
import { toWorker } from "../../util/toWorker.ts";
import { baseSort, groupByCategory } from "./groupResults.ts";
import type { AnchorProps, ResultGroup } from "./types.ts";

type LeagueRow = {
	category: string | undefined;
	text: string | string[];
	search?: string;
	anchorProps: AnchorProps;
};

type League = Awaited<ReturnType<typeof getLeagues>>[number];

const getLeagues = () => toWorker("main", "getLeagues", undefined);

const getNewLeagueRows = (onHide: () => void): LeagueRow[] =>
	menuItems
		.filter(
			(menuItem): menuItem is MenuItemLink & { path: string; text: string } =>
				menuItem.type === "link" &&
				!!menuItem.commandPalette &&
				typeof menuItem.path === "string" &&
				menuItem.path.startsWith("/new_league") &&
				typeof menuItem.text === "string",
		)
		.map((menuItem) => ({
			category: undefined,
			text: menuItem.text,
			anchorProps: {
				href: menuItem.path,
				onClick: onHide,
			},
		}));

const getLeagueRow = (l: League, onHide: () => void): LeagueRow => {
	const lastPlayed = `last played ${
		l.lastPlayed ? relativeTime(l.lastPlayed) : "???"
	}`;
	return {
		category: "Leagues",
		text: [
			`${l.name} - ${lastPlayed}`,
			`${l.phaseText} - ${l.teamRegion} ${l.teamName}`,
		],
		search: `${l.name} - ${lastPlayed} ${l.phaseText} - ${l.teamRegion} ${l.teamName}`,
		anchorProps: {
			href: `/l/${l.lid}`,
			onClick: onHide,
		},
	};
};

export const getResultsGroupedLeagues = async ({
	onHide,
	searchText,
}: {
	onHide: () => void;
	searchText: string;
}): Promise<ResultGroup[]> => {
	const leagues = await getLeagues();

	const results: LeagueRow[] = [
		{
			category: undefined,
			text: "Switch League",
			anchorProps: {
				href: "/",
				onClick: onHide,
			},
		},
		...getNewLeagueRows(onHide),
		...orderBy(leagues, "lastPlayed", "desc").map((l) =>
			getLeagueRow(l, onHide),
		),
	];

	if (searchText === "") {
		return groupByCategory(results, (result) => result.category);
	}

	// Search - return sorted by relevance, no grouping
	const filteredResults = matchSorter(results, searchText, {
		keys: [(row) => row.search ?? row.text],
		baseSort,
	});
	if (filteredResults.length === 0) {
		return [];
	}
	return [
		{
			results: filteredResults.map((row) => ({
				category: row.category,
				text: row.text,
				anchorProps: row.anchorProps,
				hideCollapsedCategory: true,
			})),
		},
	];
};
