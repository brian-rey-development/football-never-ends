import {
	useCallback,
	useEffect,
	useState,
	type Dispatch,
	type SetStateAction,
} from "react";
import { useKeyboardShortcuts } from "../../util/keyboardShortcuts.ts";
import {
	getResultsGrouped,
	type ResultsParams,
	type ResultsState,
} from "./getResultsGrouped.ts";
import { saveLastUsed } from "./lastUsed.ts";
import { MODES, type Mode } from "./types.ts";

const KEYBOARD_SHORTCUT_KEYS_OTHER = ["up", "down"] as const;

export const usePaletteInput = () => {
	const [searchTextInput, setSearchTextInput] = useState("");
	const [mode, setMode] = useState<undefined | Mode>();
	const [activeIndex, setActiveIndex] = useState<number | undefined>();

	const onChange = (newText: string) => {
		if (!mode && newText.length > 0) {
			const newMode = MODES.find((mode) => mode.key === newText[0]);
			if (newMode) {
				setMode(newMode);
				setSearchTextInput(newText.slice(1));
				setActiveIndex(newText.length > 1 ? 0 : undefined);
				return;
			}
		}

		setSearchTextInput(newText);
		setActiveIndex(newText.length > 0 ? 0 : undefined);
	};

	// Handle backspace when mode is set and there is no text - unset mode
	const onBackspace = () => {
		if (searchTextInput === "" && mode) {
			setMode(undefined);
			setActiveIndex(undefined);
		}
	};

	return {
		searchTextInput,
		mode,
		activeIndex,
		setActiveIndex,
		onChange,
		onBackspace,
	};
};

const EMPTY_RESULTS: ResultsState = {
	count: 0,
	resultsGrouped: [],
	searchText: "",
};

export const usePaletteResults = ({
	challengeNoRatings,
	godMode,
	hideDisabledTeams,
	inLeague,
	mode,
	onHide,
	playMenuOptions,
	searchText,
	teamInfoCache,
}: ResultsParams) => {
	const [results, setResults] = useState<ResultsState>(EMPTY_RESULTS);

	useEffect(() => {
		let active = true;

		getResultsGrouped({
			challengeNoRatings,
			godMode,
			hideDisabledTeams,
			inLeague,
			mode,
			onHide,
			playMenuOptions,
			searchText,
			teamInfoCache,
		}).then((newResults) => {
			if (active) {
				setResults(newResults);
			}
		});

		return () => {
			active = false;
		};
	}, [
		challengeNoRatings,
		godMode,
		hideDisabledTeams,
		inLeague,
		mode,
		onHide,
		playMenuOptions,
		searchText,
		teamInfoCache,
	]);

	return results;
};

export const useSaveLastUsedOnOpen = () => {
	useEffect(() => {
		saveLastUsed();
	}, []);
};

const stepUp = (index: number | undefined, count: number) => {
	if (index === undefined) {
		return 0;
	}

	if (index - 1 < 0) {
		return count - 1;
	}

	return index - 1;
};

const stepDown = (index: number | undefined, count: number) => {
	if (index === undefined) {
		return 0;
	}

	if (index + 1 >= count) {
		return 0;
	}

	return index + 1;
};

export const useArrowNavigation = (
	count: number,
	setActiveIndex: Dispatch<SetStateAction<number | undefined>>,
) => {
	useKeyboardShortcuts({
		category: "commandPallete",
		actions: KEYBOARD_SHORTCUT_KEYS_OTHER,
		callback: useCallback(
			(action) => {
				if (action === "up") {
					setActiveIndex((index) => stepUp(index, count));
				} else if (action === "down") {
					setActiveIndex((index) => stepDown(index, count));
				}
			},
			[count, setActiveIndex],
		),

		// This is so it works while search box is active
		disableWhileEditing: false,
	});
};
