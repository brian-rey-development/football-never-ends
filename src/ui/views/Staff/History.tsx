import type { View } from "@fne/contract";
import type { MeetingRow } from "../../../common/meetingsTypes.ts";
import {
	OUTCOME_TONES,
	summaryOf,
	type HistoryEntry,
} from "../../components/MeetingHistory.tsx";
import {
	EmptyState,
	Pairs,
	SideSheet,
	Stack,
	Text,
	Timeline,
	type TimelineItem,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { fullName } from "../../util/links.ts";

type Props = View<"staff">;

const TEXT = copy.staff.meetingsPanel;

type Person = { firstName: string; lastName: string };

const tag = (
	role: HistoryEntry["role"],
	person: Person | undefined,
	history: MeetingRow[] = [],
): HistoryEntry[] =>
	history.map((row) => ({
		...row,
		role,
		name: person ? fullName(person) : "",
	}));

// Both people's meetings in one list, newest first
const entriesOf = (props: Props): HistoryEntry[] =>
	[
		...tag("owner", props.owner, props.ownerMeetings?.history),
		...tag("coach", props.coach, props.coachMeetings?.history),
	].toSorted((a, b) => b.season - a.season || b.week - a.week);

const whenOf = (row: HistoryEntry) =>
	row.week > 0
		? fill(TEXT.lastWeek, { season: row.season, week: row.week })
		: fill(TEXT.lastPreseason, { season: row.season });

const itemOf = (row: HistoryEntry, i: number): TimelineItem => ({
	key: `${row.season}-${row.week}-${row.role}-${i}`,
	when: whenOf(row),
	content: (
		<Stack gap="xs">
			<strong>{copy.meetings.topics[row.topic]}</strong>
			<p>{summaryOf(row)}</p>
			<Pairs
				rows={[
					{ label: copy.meetings.with[row.role], value: row.name },
					{
						label: copy.staff.meetings.columns.outcome,
						value: (
							<Text tone={OUTCOME_TONES[row.outcome]}>
								{copy.meetings.outcomes[row.outcome]}
							</Text>
						),
					},
				]}
			/>
		</Stack>
	),
});

// Every meeting with the owner and the head coach, one level down from the page, in the order they were held
export const MeetingHistorySheet = ({
	props,
	open,
	onClose,
}: {
	props: Props;
	open: boolean;
	onClose: () => void;
}) => {
	const entries = entriesOf(props);
	return (
		<SideSheet
			open={open}
			onClose={onClose}
			label={copy.staff.meetings.title}
			title={copy.staff.meetings.title}
		>
			{entries.length === 0 ? (
				<EmptyState>{copy.staff.meetings.empty}</EmptyState>
			) : (
				<Timeline
					label={copy.staff.meetings.title}
					items={entries.map(itemOf)}
				/>
			)}
		</SideSheet>
	);
};
