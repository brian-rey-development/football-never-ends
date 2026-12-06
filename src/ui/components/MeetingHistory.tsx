import type {
	MeetingCounterpart,
	MeetingOutcome,
	MeetingRow,
	MeetingTopic,
} from "../../common/meetingsTypes.ts";
import { copy, fill } from "../copy.ts";
import { metaLine } from "../util/metaLine.ts";
import { Panel, Table, Text, type Column, type TextTone } from "@fne/ui";

export type HistoryEntry = MeetingRow & {
	name: string;
	role: MeetingCounterpart;
};

const CHOICE_LABELS: Partial<Record<MeetingTopic, Record<string, string>>> = {
	budget: copy.meetings.expenses,
	training: copy.training.foci,
	scheme: copy.staffTerms.offenseShort,
};

const SUMMARIES: Partial<Record<MeetingTopic, string>> = copy.meetings.summary;

const TONES: Record<MeetingOutcome, TextTone | undefined> = {
	agreed: "win",
	agreedReluctantly: undefined,
	refused: "loss",
	refusedAnnoyed: "loss",
};

export const summaryOf = (row: MeetingRow) => {
	const label =
		row.choice === undefined
			? undefined
			: CHOICE_LABELS[row.topic]?.[row.choice];
	const template = SUMMARIES[row.topic];
	return label && template
		? fill(template, { choice: label })
		: `“${row.line}”`;
};

const weekText = (week: number) =>
	week > 0
		? fill(copy.staff.meetings.week, { week })
		: copy.staff.meetings.beforeSeason;

const COLUMNS: Column<HistoryEntry>[] = [
	{
		key: "week",
		label: copy.staff.meetings.columns.week,
		align: "left",
		cell: (row) => weekText(row.week),
	},
	{
		key: "topic",
		label: copy.staff.meetings.columns.topic,
		align: "left",
		cell: (row) => copy.meetings.topics[row.topic],
	},
	{
		key: "with",
		label: copy.staff.meetings.columns.with,
		align: "left",
		cell: (row) => metaLine([row.name, copy.meetings.with[row.role]]),
	},
	{
		key: "said",
		label: copy.staff.meetings.columns.said,
		align: "left",
		fill: true,
		wrap: true,
		cell: (row) => summaryOf(row),
	},
	{
		key: "outcome",
		label: copy.staff.meetings.columns.outcome,
		align: "left",
		cell: (row) => (
			<Text tone={TONES[row.outcome]}>
				{copy.meetings.outcomes[row.outcome]}
			</Text>
		),
	},
];

const sortedRows = (rows: HistoryEntry[]) =>
	rows.toSorted((a, b) => b.season - a.season);

const historyPanel = () =>
	[...document.querySelectorAll("h2")]
		.find((h) => h.textContent === copy.staff.meetings.title)
		?.closest("section");

export const hasMeetingHistory = () => Boolean(historyPanel());

export const showMeetingHistory = () =>
	historyPanel()?.scrollIntoView({ behavior: "smooth", block: "start" });

// Meetings kept as the franchise's history, newest season first and each row in the order it was held
export const MeetingHistory = ({ rows }: { rows: HistoryEntry[] }) => (
	<Panel title={copy.staff.meetings.title} span={12} flush>
		<Table
			columns={COLUMNS}
			rows={sortedRows(rows)}
			rowKey={(row) => `${row.season}-${row.week}-${row.role}`}
			groupOf={(row) => ({
				key: String(row.season),
				label: fill(copy.staff.meetings.season, { season: row.season }),
			})}
			empty={copy.staff.meetings.empty}
		/>
	</Panel>
);
