import { useLocal } from "../../util/local.ts";
import { Dialog } from "@fne/ui";
import { copy } from "../../copy.ts";
import { activateResult } from "./activateResult.ts";
import { useProTipReminder } from "./lastUsed.ts";
import { ModeText } from "./ModeText.tsx";
import { SearchBar } from "./SearchBar.tsx";
import { SearchResults } from "./SearchResults.tsx";
import {
	useArrowNavigation,
	usePaletteInput,
	usePaletteResults,
	useSaveLastUsedOnOpen,
} from "./usePaletteState.ts";
import { useCommandPalette } from "./usePaletteVisibility.ts";

const useLocalFilters = () => {
	const {
		challengeNoRatings,
		godMode,
		hideDisabledTeams,
		lid,
		playMenuOptions,
		teamInfoCache,
	} = useLocal([
		"challengeNoRatings",
		"godMode",
		"hideDisabledTeams",
		"lid",
		"playMenuOptions",
		"teamInfoCache",
	]);

	return {
		challengeNoRatings,
		godMode,
		hideDisabledTeams,
		inLeague: lid !== undefined,
		playMenuOptions,
		teamInfoCache,
	};
};

const CommandPaletteInner = ({ onHide }: { onHide: () => void }) => {
	const filters = useLocalFilters();
	const input = usePaletteInput();
	const { resultsGrouped, count, searchText } = usePaletteResults({
		...filters,
		mode: input.mode,
		onHide,
		searchText: input.searchTextInput,
	});
	useSaveLastUsedOnOpen();
	useArrowNavigation(count, input.setActiveIndex);

	return (
		<Dialog
			open
			onClose={onHide}
			size="lg"
			label={copy.dialogLabels.commandPalette}
			bare
		>
			<SearchBar
				mode={input.mode}
				onBackspace={input.onBackspace}
				onChange={input.onChange}
				onSubmit={() => activateResult(resultsGrouped, input.activeIndex)}
				value={input.searchTextInput}
			/>

			<div className="palette-results">
				{searchText === "" && !input.mode ? (
					<p className="palette-hint">
						<ModeText inLeague={filters.inLeague} />
					</p>
				) : null}

				{resultsGrouped.length > 0 ? (
					<SearchResults
						activeIndex={input.activeIndex}
						resultsGrouped={resultsGrouped}
						searchText={searchText}
					/>
				) : (
					<div className="palette-inset">{copy.commandPalette.noResults}</div>
				)}
			</div>
		</Dialog>
	);
};

// Wrapper so useEffect stuff in CommandPaletteInner does not run until it shows
export const CommandPalette = () => {
	const { show, onHide } = useCommandPalette();

	useProTipReminder();

	if (show) {
		return <CommandPaletteInner onHide={onHide} />;
	}

	return null;
};
