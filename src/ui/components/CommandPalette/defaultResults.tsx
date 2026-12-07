import { matchSorter } from "match-sorter";
import type {
	LocalStateUI,
	MenuItemLink,
	MenuItemText,
} from "../../../common/types/ui.ts";
import { getText, makeAnchorProps } from "../../util/menuItemLinks.ts";
import { menuItems } from "../../util/menuItems.tsx";
import { runPlayMenuOption } from "../../util/runPlayMenuOption.ts";
import { baseSort, groupByCategory } from "./groupResults.ts";
import type { ResultGroup } from "./types.ts";

type Availability = {
	godMode: boolean;
	inLeague: boolean;
};

const isAvailableLink = (
	menuItem: MenuItemLink | MenuItemText,
	{ godMode, inLeague }: Availability,
): menuItem is MenuItemLink => {
	if (menuItem.type === "text") {
		return false;
	}

	if (!menuItem.commandPalette) {
		return false;
	}

	if (!menuItem.league && inLeague) {
		return false;
	}

	if (!menuItem.nonLeague && !inLeague) {
		return false;
	}

	if (menuItem.godMode && !godMode) {
		return false;
	}

	return true;
};

const getMenuEntries = (availability: Availability) => {
	const flat = menuItems
		.filter((menuItem) => menuItem.type === "link")
		.filter((menuItem) => isAvailableLink(menuItem, availability))
		.map((menuItem) => ({ category: "", menuItem }));

	const nested = menuItems
		.filter((menuItem) => menuItem.type === "header")
		.flatMap((header) =>
			header.children
				.filter((menuItem) => isAvailableLink(menuItem, availability))
				.map((menuItem) => ({ category: header.long, menuItem })),
		);

	return [...flat, ...nested];
};

const getMenuResult = (
	{ category, menuItem }: { category: string; menuItem: MenuItemLink },
	onHide: () => void,
) => {
	const anchorProps = makeAnchorProps(menuItem, onHide, true);
	const text = getText(menuItem.text);
	const prefix =
		menuItem.prefix ??
		(menuItem.godMode ? (
			<span className="legend-square god-mode app-icon-gap" />
		) : undefined);

	const search = category ? `${category} ${text}` : text;

	if (typeof text !== "string") {
		throw new Error("Should never happen");
	}

	return {
		category,
		prefix,
		text,
		search,
		anchorProps,
	};
};

const getPlayResults = (
	playMenuOptions: LocalStateUI["playMenuOptions"],
	onHide: () => void,
) =>
	playMenuOptions.map((option) => ({
		category: "Play",
		prefix: undefined,
		text: option.label,
		search: `Play ${option.label}`,
		anchorProps: {
			href: option.url,
			onClick: () => {
				onHide();
				if (!option.url) {
					void runPlayMenuOption(option.id);
				}
			},
		},
	}));

export const getResultsGroupedDefault = ({
	godMode,
	inLeague,
	onHide,
	playMenuOptions,
	searchText,
}: {
	godMode: boolean;
	inLeague: boolean;
	onHide: () => void;
	playMenuOptions: LocalStateUI["playMenuOptions"];
	searchText: string;
}): ResultGroup[] => {
	const results = getMenuEntries({ godMode, inLeague }).map((entry) =>
		getMenuResult(entry, onHide),
	);

	results.unshift(...getPlayResults(playMenuOptions, onHide));

	if (searchText === "") {
		return groupByCategory(results, (result) => result.category);
	}

	// Search - return sorted by relevance, no grouping
	const filteredResults = matchSorter(results, searchText, {
		keys: ["search"],
		baseSort,
	});
	return filteredResults.length > 0
		? [{ category: "", results: filteredResults }]
		: [];
};
