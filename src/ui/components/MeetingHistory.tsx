import type {
	MeetingCounterpart,
	MeetingOutcome,
	MeetingRow,
	MeetingTopic,
} from "../../common/meetingsTypes.ts";
import { copy, fill } from "../copy.ts";
import { metaLine } from "../util/metaLine.ts";
import { Panel } from "@fne/ui";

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

const TONES: Record<MeetingOutcome, string> = {
	agreed: "agreed",
	agreedReluctantly: "reluctant",
	refused: "refused",
	refusedAnnoyed: "refused",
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

const Row = ({ row }: { row: HistoryEntry }) => (
	<li className="st-hist-row">
		<span className="st-hist-week">{weekText(row.week)}</span>
		<div className="st-hist-body">
			<p className="st-hist-topic">{copy.meetings.topics[row.topic]}</p>
			<p className="st-hist-who">
				{metaLine([row.name, copy.meetings.with[row.role]])}
			</p>
			<p className="st-hist-summary">{summaryOf(row)}</p>
		</div>
		<span className="st-hist-outcome">
			<i data-tone={TONES[row.outcome]} aria-hidden="true" />
			{copy.meetings.outcomes[row.outcome]}
		</span>
	</li>
);

const seasonGroups = (rows: HistoryEntry[]) =>
	[...Map.groupBy(rows, (row) => row.season)].toSorted((a, b) => b[0] - a[0]);

const Group = ({
	season,
	rows,
	first,
}: {
	season: number;
	rows: HistoryEntry[];
	first: boolean;
}) => (
	<section className="st-hist-group">
		<header className="st-hist-head">
			{first ? (
				<h2 className="st-hist-title">{copy.staff.meetings.title}</h2>
			) : (
				<span />
			)}
			<span className="st-hist-season">
				{fill(copy.staff.meetings.season, { season })}
			</span>
		</header>
		<ol className="st-hist-list">
			{rows.map((row, i) => (
				<Row key={`${row.week}-${row.topic}-${i}`} row={row} />
			))}
		</ol>
	</section>
);

// Meetings kept as the franchise's history, newest season first and each row in the order it was held
export const MeetingHistory = ({ rows }: { rows: HistoryEntry[] }) => (
	<Panel span={12} className="st-hist-panel">
		{rows.length === 0 ? (
			<div className="st-hist-head st-hist-empty">
				<h2 className="st-hist-title">{copy.staff.meetings.title}</h2>
				<span>{copy.staff.meetings.empty}</span>
			</div>
		) : (
			seasonGroups(rows).map(([season, group], i) => (
				<Group key={season} season={season} rows={group} first={i === 0} />
			))
		)}
	</Panel>
);
