import fastDeepEqual from "fast-deep-equal";
import type {
	KeyboardShortcut,
	KeyboardShortcutCategories,
	KeyboardShortcutsLocal,
} from "../../../common/keyboardShortcuts.ts";
import { keyboardShortcuts } from "../../util/keyboardShortcuts.ts";

export type ShortcutOrNull = KeyboardShortcut | null;

export type Edits = NonNullable<KeyboardShortcutsLocal>;

export type ShortcutRow = {
	id: string;
	category: KeyboardShortcutCategories;
	action: string;
	name: string;
	shortcut: ShortcutOrNull;
	edited: boolean;
	conflict: boolean;
};

export const CATEGORIES: KeyboardShortcutCategories[] = [
	"playMenu",
	"playPauseNext",
	"commandPallete",
	"boxScore",
];

const defaultsOf = (category: KeyboardShortcutCategories) =>
	Object.entries(keyboardShortcuts[category]);

const overridesOf = (edits: Edits, category: KeyboardShortcutCategories) =>
	new Map(Object.entries(edits[category] ?? {}));

const conflictKeyOf = (shortcut: ShortcutOrNull) =>
	shortcut === null
		? "null"
		: JSON.stringify([
				shortcut.altKey,
				shortcut.ctrlKey,
				shortcut.metaKey,
				shortcut.shiftKey,
				shortcut.key,
			]);

type Draft = Omit<ShortcutRow, "conflict"> & { conflictKey: string };

const draftsOf = (edits: Edits, category: KeyboardShortcutCategories) => {
	const overrides = overridesOf(edits, category);
	return defaultsOf(category).flatMap(([action, info]): Draft[] => {
		if (!info.customizable) {
			return [];
		}
		const override = overrides.get(action);
		const shortcut = override === undefined ? info.shortcut : override;
		return [
			{
				id: `${category}.${action}`,
				category,
				action,
				name: info.name,
				shortcut,
				edited:
					override !== undefined && !fastDeepEqual(shortcut, info.shortcut),
				conflictKey: conflictKeyOf(shortcut),
			},
		];
	});
};

// Two actions on one key combination cancel each other, so every row that shares its combination is a conflict
export const rowsByCategory = (edits: Edits) => {
	const drafts = CATEGORIES.flatMap((category) => draftsOf(edits, category));
	const counts = Map.groupBy(drafts, (draft) => draft.conflictKey);
	return CATEGORIES.map((category) => ({
		category,
		rows: drafts
			.filter((draft) => draft.category === category)
			.map(({ conflictKey, ...row }): ShortcutRow => ({
				...row,
				conflict: (counts.get(conflictKey)?.length ?? 0) > 1,
			})),
	}));
};

// Overrides equal to the default are not worth storing
export const pruneDefaults = (edits: Edits) => {
	const pruned: Edits = {};
	for (const category of CATEGORIES) {
		const defaults = new Map(defaultsOf(category));
		for (const [action, shortcut] of overridesOf(edits, category)) {
			if (
				shortcut !== undefined &&
				!fastDeepEqual(shortcut, defaults.get(action)?.shortcut)
			) {
				pruned[category] = { ...pruned[category], [action]: shortcut };
			}
		}
	}
	return pruned;
};

export const withShortcut = (
	edits: Edits,
	category: KeyboardShortcutCategories,
	action: string,
	shortcut: ShortcutOrNull | undefined,
): Edits => ({
	...edits,
	[category]: { ...edits[category], [action]: shortcut },
});
