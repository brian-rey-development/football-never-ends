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
import type { SortDir } from "@fne/ui";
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

export type SortState = { key: string; dir: SortDir };

export type SortValue = number | string | undefined;

const posIndex = (pos: string) => {
	const index = positionIndex(pos);
	return index === -1 ? POSITIONS.length : index;
};

const matches = (p: RosterPlayer, { pos, query }: Filters) =>
	(pos === ALL_POSITIONS || p.pos === pos) &&
	p.name.toLowerCase().includes(query.trim().toLowerCase());

const compareDefined = (a: number | string, b: number | string) =>
	typeof a === "number" && typeof b === "number"
		? a - b
		: String(a).localeCompare(String(b));

// A player without the stat sorts last whichever way the column is sorted
const compare = (a: SortValue, b: SortValue, sign: number) =>
	a === undefined || b === undefined
		? Number(a === undefined) - Number(b === undefined)
		: sign * compareDefined(a, b);

// Grouped rows keep the depth chart order of positions and sort inside each group, so the chosen sort never scatters a position across the table
export const visibleRows = (
	players: RosterPlayer[],
	filters: Filters,
	sort: SortState,
	sortValue: (p: RosterPlayer) => SortValue,
	grouped: boolean,
) => {
	const sign = sort.dir === "asc" ? 1 : -1;
	return players
		.filter((p) => matches(p, filters))
		.toSorted(
			(a, b) =>
				(grouped ? posIndex(a.pos) - posIndex(b.pos) : 0) ||
				compare(sortValue(a), sortValue(b), sign),
		);
};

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
