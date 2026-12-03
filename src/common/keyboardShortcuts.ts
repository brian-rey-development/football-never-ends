export type KeyboardShortcut = {
	readonly altKey: boolean;
	readonly ctrlKey: boolean;
	readonly metaKey: boolean;
	readonly shiftKey: boolean;
	readonly key: string;
};

export type KeyboardShortcutInfo = {
	name: string;
	customizable: boolean;
	shortcut: KeyboardShortcut;
};

export type FastForwardKey = "o" | "t" | "s" | "c" | "q" | "g" | "u";

type KeyboardShortcutActions = {
	boxScore: "previous" | "next";
	playMenu:
		| "primary"
		| "secondary"
		| "week"
		| "month"
		| "live"
		| "allStarGame"
		| "tradeDeadline";
	playPauseNext: "playPause" | "next" | FastForwardKey;
	commandPallete: "open" | "up" | "down";
};

export type KeyboardShortcuts = {
	[Category in keyof KeyboardShortcutActions]: Record<
		KeyboardShortcutActions[Category],
		KeyboardShortcutInfo
	>;
};

export type KeyboardShortcutsLocal =
	| {
			[Category in keyof KeyboardShortcuts]?: {
				[Action in keyof KeyboardShortcuts[Category]]?: KeyboardShortcut | null;
			};
	  }
	| undefined;

export type KeyboardShortcutCategories = keyof KeyboardShortcuts;
