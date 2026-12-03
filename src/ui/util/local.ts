import { createWithEqualityFn } from "zustand/traditional";
import { shallow } from "zustand/shallow";
import type { LocalStateUI } from "../../common/types/ui.ts";
import type { GameAttributesLeague } from "../../common/types/gameAttributes.ts";
import { defaultGameAttributes } from "../../common/defaultGameAttributes.ts";
import { safeLocalStorage } from "./safeLocalStorage.ts";
import { DEFAULT_GAME_PREDICTION } from "../../common/constants.ts";
import { gameAttributesSyncedToUi } from "../../common/gameAttributesSyncedToUi.ts";

// These are variables that are needed to display parts of the UI not driven explicitly by worker/views/*.js files. Like
// the top navbar, the multi team menu, etc. They come from gameAttributes and elsewhere.

type LocalActions = {
	deleteGames: (gids: number[]) => void;
	mergeGames: (games: LocalStateUI["games"]) => void;
	resetLeague: () => void;
	setFocusMode: (focusMode: boolean) => void;
	setSidebarOpen: (sidebarOpen: boolean) => void;
	update: (obj: Partial<LocalStateUI>) => void;
	updateGameAttributes: (
		gameAttributes: Partial<GameAttributesLeague>,
		flagOverrides?: LocalStateUI["flagOverrides"],
	) => void;
};

const defaultUnits: "metric" | "us" =
	window.navigator.language === "en-US" ? "us" : "metric";

type LocalStateWithActions = LocalStateUI & {
	actions: LocalActions;
};

let initialSidebarOpen: boolean;
if (window.innerWidth >= 1200) {
	// Large screen - default may be saved, if not default to open
	const saved = safeLocalStorage.getItem("sidebarOpen");
	initialSidebarOpen = saved !== "false";
} else {
	initialSidebarOpen = false;
}

// State specific to a league, reset when switching leagues. statusText and phaseText are not included because they will be set later, no need to reset them and cause UI flicker
const getLeagueState = (): Pick<
	LocalStateUI,
	| (typeof gameAttributesSyncedToUi)[number]
	| "games"
	| "liveGameInProgress"
	| "playMenuOptions"
	| "unreadMessages"
> => ({
	alwaysShowCountry: false,
	budget: defaultGameAttributes.budget,
	challengeNoRatings: false,
	challengeNoTrades: false,
	currencyFormat: defaultGameAttributes.currencyFormat,
	draftType: defaultGameAttributes.draftType,
	fantasyPoints: undefined,
	gameOver: false,
	gender: defaultGameAttributes.gender,
	godMode: false,
	hideDisabledTeams: false,
	homeCourtAdvantage: defaultGameAttributes.homeCourtAdvantage,
	luxuryPayroll: defaultGameAttributes.luxuryPayroll,
	luxuryTax: defaultGameAttributes.luxuryTax,
	maxContract: defaultGameAttributes.maxContract,
	minContract: defaultGameAttributes.minContract,
	minPayroll: defaultGameAttributes.minPayroll,
	neutralSite: defaultGameAttributes.neutralSite,
	nextPhase: undefined,
	numGames: defaultGameAttributes.numGames[0].value,
	numPeriods: defaultGameAttributes.numPeriods,
	numWatchColors: defaultGameAttributes.numWatchColors,
	otherTeamsWantToHire: false,
	phase: 0,
	quarterLength: defaultGameAttributes.quarterLength,
	salaryCap: defaultGameAttributes.salaryCap,
	salaryCapType: defaultGameAttributes.salaryCapType,
	season: 0,
	spectator: false,
	startingSeason: 0,
	teamInfoCache: [],
	userTid: 0,
	userTids: [],
	games: [],
	liveGameInProgress: false,
	playMenuOptions: [],
	unreadMessages: 0,

	// Controller.tsx relies on this being undefined (or at least different than the new lid) to trigger calling beforeView.league
	lid: undefined,
});

const useLocalRaw = createWithEqualityFn<LocalStateWithActions>(
	(set, get) => ({
		...getLeagueState(),
		customMenu: undefined,
		flagOverrides: {},
		fullNames: false,
		gamePrediction: DEFAULT_GAME_PREDICTION,
		gameSimInProgress: false,
		keyboardShortcuts: undefined,
		phaseText: "",
		popup: window.location.search === "?w=popup",
		focusMode: false,
		sidebarOpen: initialSidebarOpen,
		statusText: "Idle",
		units: defaultUnits,
		workerBusy: false,
		title: undefined,
		hideNewWindow: false,
		jumpTo: false,
		jumpToSeason: undefined,
		dropdown: undefined,
		moreInfoSeason: undefined,
		moreInfoTid: undefined,
		stickyFormButtons: false,

		actions: {
			deleteGames(gids: number[]) {
				set((state) => {
					const newGames = state.games.filter(
						(game) => !gids.includes(game.gid),
					);

					return {
						games: newGames,
					};
				});
			},

			mergeGames(games: LocalStateUI["games"]) {
				set((state) => {
					const newGames = state.games.slice();

					for (const game of games) {
						const index = newGames.findIndex(
							(newGame) => newGame.gid === game.gid,
						);
						if (index >= 0) {
							newGames[index] = game;
						} else {
							newGames.push(game);
						}
					}

					return {
						games: newGames,
					};
				});
			},

			resetLeague() {
				set(getLeagueState());
			},

			setFocusMode(focusMode: boolean) {
				set({ focusMode });
			},

			setSidebarOpen(sidebarOpen: boolean) {
				if (window.innerWidth >= 1200) {
					if (sidebarOpen) {
						// Don't save true, cause default is true
						safeLocalStorage.removeItem("sidebarOpen");
					} else {
						safeLocalStorage.setItem("sidebarOpen", "false");
					}
				}

				set({ sidebarOpen });
			},

			update(obj: Partial<LocalStateUI>) {
				if (Object.hasOwn(obj, "units") && obj.units === undefined) {
					obj.units = defaultUnits;
				}

				set(obj);
			},

			updateGameAttributes(
				gameAttributes: Partial<GameAttributesLeague>,
				flagOverrides?: LocalStateUI["flagOverrides"],
			) {
				let update = false;

				const updates: Partial<LocalStateUI> = {};

				const state = get();
				for (const key of gameAttributesSyncedToUi) {
					if (
						Object.hasOwn(gameAttributes, key) &&
						state[key] !== gameAttributes[key]
					) {
						Object.assign(updates, { [key]: gameAttributes[key] });
						update = true;
					}
				}

				if (flagOverrides) {
					updates.flagOverrides = flagOverrides;
					update = true;
				}

				if (update) {
					set((state) => ({ ...state, ...updates }));
				}
			},
		},
	}),
	shallow,
);

const useLocal = <Key extends keyof LocalStateUI>(keys: Key[]) => {
	const selector = (state: LocalStateUI) => {
		const obj = {} as Pick<LocalStateUI, Key>;
		for (const key of keys) {
			obj[key] = state[key];
		}
		return obj;
	};

	return useLocalRaw(selector);
};

const local = useLocalRaw;

// This assumes the actions object never changes!
const localActions = local.getState().actions;

export { local, localActions, useLocal };
