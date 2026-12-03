import type { UndoLog } from "../UndoLog.ts";
import type { TitleBarDropdown } from "../dropdownTypes.ts";
import type { gameAttributesSyncedToUi } from "../gameAttributesSyncedToUi.ts";
import type {
	KeyboardShortcuts,
	KeyboardShortcutsLocal,
} from "../keyboardShortcuts.ts";
import type { LeagueUrlParts } from "@fne/contract";
import type { ReactNode } from "react";
import type { GameAttributesLeague } from "./gameAttributes.ts";
import type { SeasonLeaders } from "./league.ts";
import type { Phase } from "./phase.ts";
import type { Player, PlayerBioInfoProcessed } from "./player.ts";

export type MenuItemLink = {
	type: "link";
	active?: (pageID?: string) => boolean;
	league?: true;
	godMode?: true;
	nonLeague?: true;
	commandPalette?: true;
	commandPaletteOnly?: true;
	onClick?: () => undefined | void | false | Promise<undefined | void | false>; // Return false to leave sidebar open
	path?: string | LeagueUrlParts;
	prefix?: ReactNode;
	text:
		| Exclude<ReactNode, null | undefined | number | boolean>
		| {
				side: Exclude<ReactNode, null | undefined | number | boolean>;
				top: Exclude<ReactNode, null | undefined | number | boolean>;
		  };
};

export type MenuItemHeader = {
	type: "header";
	long: string;
	short: string;
	league?: true;
	nonLeague?: true;
	commandPalette?: true;
	commandPaletteOnly?: true;
	children: (MenuItemLink | MenuItemText)[];
};

export type MenuItemText = {
	type: "text";
	text: string;
};

export type Option = {
	id: string;
	label: string;
	url?: string;
	keyboardShortcut?: keyof KeyboardShortcuts["playMenu"];
};

export type GamePrediction = "probability" | "spread";

export type Options = {
	fullNames?: boolean;
	phaseChangeRedirects: Phase[];
	units?: "metric" | "us";
};

type LocalStateUIGameTeam = {
	ovr?: number;
	tid: number;
	playoffs?: {
		seed: number;
		won: number;
		lost: number;
	};
} & (
	| {
			pts: number;
			sPts?: number;
	  }
	| {
			pts?: undefined;
			sPts?: undefined;
	  }
);

type GameAttributesSyncedToUi = (typeof gameAttributesSyncedToUi)[number];

export type LocalStateUI = {
	customMenu?: MenuItemHeader;
	flagOverrides: Record<string, string>;
	gameSimInProgress: boolean;
	games: {
		finals?: boolean;
		forceWin?: number; // Number of iterations - defined means result was forced
		gid: number;
		numPeriods?: number;
		overtimes?: number;
		teams: [LocalStateUIGameTeam, LocalStateUIGameTeam];
	}[];
	fullNames: boolean;
	gamePrediction: GamePrediction;
	keyboardShortcuts: KeyboardShortcutsLocal;
	leagueCreation?: {
		id: string;
		status: string;
	};
	leagueCreationPercent?: {
		id: string;
		percent: number;
	};
	lid?: number;
	liveGameInProgress: boolean;
	phaseText: string;
	playMenuOptions: Option[];
	popup: boolean;
	// Hides the app chrome so a page such as the live game can use the whole window
	focusMode: boolean;
	sidebarOpen: boolean;
	statusText: string;
	units: "metric" | "us";
	workerBusy: boolean;
	title?: string;
	unreadMessages: number;
	hideNewWindow: boolean;
	jumpTo: boolean;
	jumpToSeason?: number | "all" | "career";
	dropdown?: TitleBarDropdown;
	moreInfoSeason?: number;
	moreInfoTid?: number;
	stickyFormButtons: boolean;
} & {
	[Key in Exclude<GameAttributesSyncedToUi, "lid">]: GameAttributesLeague[Key];
};

export type Local = {
	autoPlayUntil?: {
		reject: (error: Error) => void;
		resolve: () => void;
		phase: number;
		season: number;

		// Time in milliseconds of the start of auto play
		start: number;
	};
	autoSave: boolean;
	exhibitionGamePlayers?: Record<number, Player>;
	fantasyDraftResults: (Player & {
		prevAbbrev: string | undefined;
		prevTid: number;
	})[];
	leagueLoaded: boolean;
	liveSimRatingsStatsPopoverPlayers: Record<number, Player> | undefined;
	phaseText: string;
	playerBioInfo?: PlayerBioInfoProcessed;
	playerOvrMean: number;
	playerOvrStd: number;
	playerOvrMeanStdStale: boolean;

	// Scouting budget levels keyed lid:season:phase:tid, loaded ahead so views can read them synchronously
	scoutingLevels: Map<string, number>;

	// League norms of each composite rating by position, from the user's own estimates, for scouting report text
	scoutingNorms: {
		key: string;
		byPos: Record<string, Record<string, { mean: number; sd: number }>>;
	};
	playingUntilEndOfRound: boolean;
	realPlayerActiveSeasons:
		| Record<
				string,
				Record<number, number | undefined> & {
					retiredUntil?: Record<number, number>;
				}
		  >
		| undefined;
	seasonLeaders: SeasonLeaders | undefined;
	statusText: string;
	undoLog: UndoLog;
	unviewedSeasonSummary: boolean;
};
