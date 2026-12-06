import { Table, Text, Tip, type Column, type TextTone } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { teamLabel, teamTip } from "./columns.tsx";
import {
	SUMMARY_KEYS,
	outlierOf,
	summarize,
	totalOf,
	type Counts,
	type Summary,
	type SummaryKey,
} from "./summaryCounts.ts";
import type { Schedule, Team } from "./types.ts";

type SummaryRow = {
	key: string;
	label: string;
	tip?: string;
	counts: Counts;
	tones: Record<number, TextTone | undefined>;
};

const CATEGORY_LABEL: Record<SummaryKey, { label: string; tip?: string }> = {
	total: { label: copy.scheduleEditor.summary.total },
	conf: { label: copy.scheduleEditor.summary.conf },
	div: { label: copy.scheduleEditor.summary.div },
	beforeAllStarGame: {
		label: copy.scheduleEditor.summary.beforeAsg,
		tip: copy.scheduleEditor.summary.beforeAsgDesc,
	},
	afterAllStarGame: {
		label: copy.scheduleEditor.summary.afterAsg,
		tip: copy.scheduleEditor.summary.afterAsgDesc,
	},
};

const hasAllStarGameKeys = (summary: Summary, key: SummaryKey) =>
	summary.seenAllStarGame ||
	(key !== "beforeAllStarGame" && key !== "afterAllStarGame");

const withTones = (
	row: Omit<SummaryRow, "tones">,
	teams: Team[],
): SummaryRow => {
	const toneOf = outlierOf(teams.map((t) => totalOf(row.counts[t.tid]!)));
	return {
		...row,
		tones: Object.fromEntries(
			teams.map((t) => [t.tid, toneOf(totalOf(row.counts[t.tid]!))]),
		),
	};
};

const summaryRows = (summary: Summary, teams: Team[]): SummaryRow[] => [
	...SUMMARY_KEYS.filter((key) => hasAllStarGameKeys(summary, key)).map((key) =>
		withTones(
			{ key, ...CATEGORY_LABEL[key], counts: summary.byCategory[key] },
			teams,
		),
	),
	...teams.map((team) =>
		withTones(
			{
				key: `vs-${team.tid}`,
				label: fill(copy.scheduleEditor.summary.versus, {
					abbrev: team.seasonAttrs.abbrev,
				}),
				counts: Object.fromEntries(
					teams.map((other) => [
						other.tid,
						summary.byOpponent[other.tid]![team.tid]!,
					]),
				),
			},
			teams,
		),
	),
];

const CountCell = ({
	counts,
	team,
	tone,
}: {
	counts: Counts;
	team: Team;
	tone: TextTone | undefined;
}) => {
	const count = counts[team.tid]!;
	return (
		<>
			<Text tone={tone}>{totalOf(count)}</Text>
			<Text tone="sub">
				{fill(copy.scheduleEditor.summary.split, {
					home: count.home,
					away: count.away,
				})}
			</Text>
		</>
	);
};

const summaryColumns = (
	teams: Team[],
	userTid: number,
): Column<SummaryRow>[] => [
	{
		key: "label",
		label: copy.scheduleEditor.summary.rowHeader,
		align: "left",
		fill: true,
		cell: (row) => (row.tip ? <Tip tip={row.tip}>{row.label}</Tip> : row.label),
	},
	...teams.map((team): Column<SummaryRow> => ({
		key: String(team.tid),
		label: teamLabel(team, userTid),
		tip: teamTip(team),
		align: "center",
		cell: (row) => (
			<CountCell counts={row.counts} team={team} tone={row.tones[team.tid]} />
		),
	})),
];

export const SummaryTable = ({
	schedule,
	teams,
	teamsByTid,
	userTid,
}: {
	schedule: Schedule;
	teams: Team[];
	teamsByTid: Record<number, Team | undefined>;
	userTid: number;
}) => (
	<Table
		columns={summaryColumns(teams, userTid)}
		rows={summaryRows(summarize(schedule, teams, teamsByTid), teams)}
		rowKey={(row) => row.key}
		scroll
	/>
);
