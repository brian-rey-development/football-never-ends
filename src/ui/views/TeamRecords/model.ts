import { copy, fill } from "../../copy.ts";
import type { View } from "@fne/contract";
import { helpers } from "../../util/helpers.ts";

export type RecordsView = View<"teamRecords">;
export type RecordRow = RecordsView["teams"][number];
export type ByType = RecordsView["byType"];
export type Filter = RecordsView["filter"];

export const BY_TYPES: { id: ByType; label: string }[] = [
	{ id: "by_team", label: copy.terms.teams.label },
	{ id: "by_conf", label: copy.teamRecords.byTypes.conferences },
	{ id: "by_div", label: copy.teamRecords.byTypes.divisions },
];

const NOUNS: Record<string, string> = copy.teamRecords.nouns;

export const nounOf = (byType: ByType) =>
	NOUNS[byType] ?? copy.teamRecords.nouns.by_team;

export const FILTERS: { id: Filter; label: string }[] = [
	{ id: "all", label: copy.terms.allSeasons.label },
	{ id: "your_teams", label: copy.teamRecords.filters.yourSeasons },
];

// Rows for old names and gaps sit beside the franchise they belong to, so they are shown only on request
export const isFormer = (row: RecordRow) => !row.root || Boolean(row.disabled);

export const rowName = (row: RecordRow, byType: ByType) =>
	byType === "by_team" ? `${row.region} ${row.name}` : row.name;

export const spanText = (row: RecordRow) =>
	row.start === undefined
		? ""
		: row.start === row.end
			? String(row.start)
			: `${row.start}–${row.end}`;

export const lastText = (last: number | undefined) =>
	last === undefined ? undefined : fill(copy.teamRecords.last, { year: last });

export const recordText = (row: RecordRow) => helpers.formatRecord(row);

// Award columns only earn their space once somebody has won one
export const wonAwards = (view: RecordsView) =>
	view.awardTypes.filter((award) =>
		view.teams.some((row) => (row.custom[award.shortName] ?? 0) > 0),
	);
