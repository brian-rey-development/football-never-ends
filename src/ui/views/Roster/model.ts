import { type Range, meanOr } from "@fne/kernel";
import { copy } from "../../copy.ts";
import {
	POSITIONS,
	positionIndex,
	type FootballRoster,
	type RosterPlayer,
	type RosterSlot,
	roleSpan,
} from "@fne/football";
import { roleText } from "../../util/gradeText.ts";

export type RosterTab =
	| "overview"
	| "performance"
	| "contracts"
	| "development"
	| "health"
	| "custom";

export const TABS: { id: RosterTab; label: string }[] = [
	{ id: "overview", label: copy.roster.tabs.overview },
	{ id: "performance", label: copy.roster.tabs.performance },
	{ id: "contracts", label: copy.roster.tabs.contracts },
	{ id: "development", label: copy.roster.tabs.development },
	{ id: "health", label: copy.roster.tabs.health },
	{ id: "custom", label: copy.roster.tabs.custom },
];

export const ALL_POSITIONS = "all";

export type Filters = { pos: string; query: string };

export type SortValue = number | string | undefined;

const posIndex = (pos: string) => {
	const index = positionIndex(pos);
	return index === -1 ? POSITIONS.length : index;
};

const matches = (p: RosterPlayer, { pos, query }: Filters) =>
	(pos === ALL_POSITIONS || p.pos === pos) &&
	p.name.toLowerCase().includes(query.trim().toLowerCase());

export const filterRows = (players: RosterPlayer[], filters: Filters) =>
	players.filter((p) => matches(p, filters));

// Grouped rows keep the depth chart order of positions, and the sort already applied stays inside each group because the sort is stable
export const inPositionOrder = (rows: RosterPlayer[]) =>
	rows.toSorted((a, b) => posIndex(a.pos) - posIndex(b.pos));

export const slotOf = (roster: FootballRoster, pos: string) =>
	roster.slots.find((slot) => slot.pos === pos);

export const roleOf = (
	range: Range | undefined,
	slot: RosterSlot | undefined,
) => {
	const span =
		range && slot?.starterOvr !== undefined
			? roleSpan(range, slot.starterOvr)
			: undefined;
	return span ? roleText(span) : undefined;
};

export const projectionText = (p: RosterPlayer, slot: RosterSlot | undefined) =>
	roleOf(p.pot, slot);

export const healthy = (p: RosterPlayer) => p.injury === undefined;

export const capShare = (salary: number, roster: FootballRoster) =>
	roster.cap.salaryCap > 0 ? salary / roster.cap.salaryCap : 0;

export const averageAge = (players: RosterPlayer[]) =>
	meanOr(
		players.map((p) => p.age),
		0,
	);

const GROUP_LABEL: Record<string, string> = copy.roster.groups;

export const groupLabel = (pos: string) => GROUP_LABEL[pos] ?? pos;
