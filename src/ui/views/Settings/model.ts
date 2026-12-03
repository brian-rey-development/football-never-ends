import fastDeepEqual from "fast-deep-equal";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../../common/helpers.ts";
import type { State } from "./SettingsForm.tsx";
import type { Category, Key, SettingDef } from "./types.ts";

const GROUP_IDS = [
	"season",
	"teams",
	"money",
	"games",
	"events",
	"modes",
] as const;

export type GroupId = (typeof GROUP_IDS)[number];

export const GROUPS: Record<GroupId, readonly Category[]> = {
	season: [
		"New League",
		"General",
		"Schedule",
		"Standings",
		"Playoffs",
		"All-Star",
	],
	teams: ["Teams", "Players", "Draft", "Injuries"],
	money: ["Finances", "Contracts", "Rookie Contracts", "Inflation"],
	games: ["Game Simulation", "Tendencies"],
	events: ["Events", "Team Movement"],
	modes: ["Challenge Modes", "Game Modes", "UI"],
};

export type Section = { category: Category; settings: SettingDef[] };

export type GroupStat = { id: GroupId; total: number; changed: number };

type ChangedKeys = ReadonlySet<keyof State>;

const GROUP_BY_CATEGORY = new Map<Category, GroupId>(
	GROUP_IDS.flatMap((id) =>
		GROUPS[id].map((category): [Category, GroupId] => [category, id]),
	),
);

export const groupOf = (category: Category) => GROUP_BY_CATEGORY.get(category);

const KEPT_PHRASES = ["Hall of Fame", "Groundhog Day", "All-Star"].map(
	(phrase) => phrase.split(" "),
);

const keepsCase = (word: string) =>
	/\d/.test(word) || (/[A-Z]{2}/.test(word) && !/[a-z]/.test(word));

const lowerPart = (part: string) =>
	keepsCase(part) ? part : part.toLowerCase();

const lowerWord = (word: string) => word.split("-").map(lowerPart).join("-");

// The first word keeps its capital, so only the parts after a hyphen are lowered
const firstWord = (word: string) => {
	const [head = "", ...rest] = word.split("-");
	return [head, ...rest.map(lowerPart)].join("-");
};

const phraseStartsAt = (words: string[], at: number, phrase: string[]) =>
	phrase.every((word, offset) => words[at + offset] === word);

const keptIndexes = (words: string[]) => {
	const kept = new Set<number>();
	for (const phrase of KEPT_PHRASES) {
		for (let at = 0; at < words.length; at++) {
			if (phraseStartsAt(words, at, phrase)) {
				phrase.forEach((_, offset) => kept.add(at + offset));
			}
		}
	}
	return kept;
};

// Setting names are Title Case and shared with other sports, so the football screens show them in sentence case
export const settingLabel = (name: string) => {
	const words = name
		.replace(/^#\s+/, "")
		.split(/\s+/)
		.filter((word) => word !== "");
	const kept = keptIndexes(words);
	return words
		.map((word, i) => {
			if (kept.has(i)) {
				return word;
			}
			return i === 0 ? firstWord(word) : lowerWord(word);
		})
		.join(" ");
};

export const changedKeys = <T extends object>(
	state: T,
	initial: T,
): ReadonlySet<keyof T> =>
	new Set(
		helpers
			.keys(state)
			.filter((key) => !fastDeepEqual(state[key], initial[key])),
	);

export const resetKeys = <T extends object>(
	state: T,
	initial: T,
	keys: readonly (keyof T)[],
): T => ({
	...state,
	...Object.fromEntries(keys.map((key) => [key, initial[key]])),
});

export const settingKeys = (setting: SettingDef): Key[] => [
	setting.key,
	...(setting.partners ?? []),
];

export const isChanged = (setting: SettingDef, changed: ChangedKeys) =>
	settingKeys(setting).some((key) => changed.has(key));

export const changeCount = (settings: SettingDef[], changed: ChangedKeys) =>
	settings.filter((setting) => isChanged(setting, changed)).length +
	(changed.has("godMode") ? 1 : 0);

export const isWide = (setting: SettingDef) =>
	!!setting.maxWidth || !!setting.customForm;

// The sections to show, in group order. Without a group, every group is searched
export const visibleSections = (
	settings: SettingDef[],
	groupId: GroupId | undefined,
): Section[] =>
	(groupId === undefined ? GROUP_IDS : [groupId])
		.flatMap((id) => GROUPS[id])
		.map((category) => ({
			category,
			settings: settings.filter((setting) => setting.category === category),
		}))
		.filter((section) => section.settings.length > 0);

export const groupStats = (
	settings: SettingDef[],
	changed: ChangedKeys,
): GroupStat[] =>
	GROUP_IDS.map((id) => {
		const inGroup = settings.filter(
			(setting) => groupOf(setting.category) === id,
		);
		return {
			id,
			total: inGroup.length,
			changed: inGroup.filter((setting) => isChanged(setting, changed)).length,
		};
	}).filter((stat) => stat.total > 0);

export const selectedGroup = (
	stats: GroupStat[],
	wanted: GroupId,
	searching: boolean,
) =>
	searching
		? undefined
		: (stats.find((stat) => stat.id === wanted) ?? stats[0])?.id;

const countText = (n: number) =>
	n === 1 ? copy.settings.countOne : fill(copy.settings.count, { n });

export const sectionMeta = (count: number, playoffTeams: number | undefined) =>
	playoffTeams === undefined
		? countText(count)
		: fill(copy.settings.playoffTeams, { n: playoffTeams });

// A new league has nothing saved yet, so its count is of changes made on this screen
export const unsavedText = (n: number, newLeague = false) => {
	const status = newLeague
		? copy.settings.newLeague.status
		: copy.settings.status;
	if (n === 0) {
		return status.clean;
	}
	return n === 1 ? status.dirtyOne : fill(status.dirty, { n });
};
