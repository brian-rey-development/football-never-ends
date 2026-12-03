import { copy } from "../../copy.ts";
import type { View } from "@fne/contract";

export type GroupsView = View<"colleges">;
export type Group = GroupsView["infos"][number];
export type GroupType =
	| "college"
	| "country"
	| "draftPosition"
	| "jerseyNumbers";

export const TITLES: Record<GroupType, string> = copy.colleges.titles;

export const GROUP_LABELS: Record<GroupType, string> =
	copy.colleges.groupLabels;

export const PLURALS: Record<GroupType, string> = copy.colleges.plurals;

// Each group links to its own ranked list of players
export const MOST_TYPES: Record<GroupType, string> = {
	college: "college",
	country: "country",
	draftPosition: "at_pick",
	jerseyNumbers: "jersey_number",
};

export const groupName = (type: GroupType, g: Pick<Group, "name">) =>
	type === "draftPosition" && g.name === "undrafted"
		? copy.colleges.undrafted
		: g.name;

export const perPlayer = (total: number, players: number) =>
	players === 0 ? 0 : total / players;
