import { useState } from "react";
import type { View } from "@fne/contract";
import type {
	MeetingCounterpart,
	RelationshipWord,
} from "../../../common/meetingsTypes.ts";
import { MeetingDialog } from "../../components/MeetingDialog/index.tsx";
import { whyOf } from "../../components/MeetingDialog/Unavailable.tsx";
import {
	Button,
	Panel,
	Stack,
	Table,
	Text,
	type Column,
	type TextTone,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { fullName } from "../../util/links.ts";
import { MeetingHistorySheet } from "./History.tsx";
import type { StaffMeetings } from "./types.ts";
import { useTeamDress } from "./useTeamDress.ts";

type Props = View<"staff">;

const TEXT = copy.staff.meetingsPanel;

export const RELATIONSHIP_TONE: Record<RelationshipWord, TextTone | undefined> =
	{
		Trusting: "better",
		Warm: "better",
		Neutral: undefined,
		Wary: "worse",
		Strained: "worse",
	};

type Person = { firstName: string; lastName: string };

type Row = {
	kind: Extract<MeetingCounterpart, "owner" | "coach">;
	person: Person;
	meetings: StaffMeetings;
};

const rowsOf = (props: Props): Row[] => [
	...(props.owner && props.ownerMeetings
		? [
				{
					kind: "owner" as const,
					person: props.owner,
					meetings: props.ownerMeetings,
				},
			]
		: []),
	...(props.coach && props.coachMeetings
		? [
				{
					kind: "coach" as const,
					person: props.coach,
					meetings: props.coachMeetings,
				},
			]
		: []),
];

const lastText = ({ meetings }: Row) => {
	const last = meetings.options.last;
	if (!last) {
		return TEXT.neverMet;
	}
	return last.week > 0
		? fill(TEXT.lastWeek, { season: last.season, week: last.week })
		: fill(TEXT.lastPreseason, { season: last.season });
};

const COLUMNS: Column<Row>[] = [
	{
		key: "with",
		label: TEXT.columns.with,
		align: "left",
		fill: true,
		cell: (row) => (
			<Stack gap="xs">
				<strong>{fullName(row.person)}</strong>
				<Text tone="muted">{copy.meetings.with[row.kind]}</Text>
			</Stack>
		),
	},
	{
		key: "relationship",
		label: TEXT.columns.relationship,
		tip: TEXT.columns.relationshipTip,
		align: "left",
		cell: (row) => {
			const word = row.meetings.options.relationship;
			return (
				<Stack gap="xs">
					<Text tone={RELATIONSHIP_TONE[word]}>
						{copy.staffTerms.relationship[word]}
					</Text>
					<Text tone="muted">{lastText(row)}</Text>
				</Stack>
			);
		},
	},
];

const isOpen = (row: Row) =>
	row.meetings.options.topics.some((t) => t.available);

const MeetButton = ({ row, onMeet }: { row: Row; onMeet: () => void }) => (
	<Button
		onClick={onMeet}
		disabled={!isOpen(row)}
		reason={whyOf(row.meetings.options, row.person.firstName)}
		aria-label={fill(TEXT.meetWith, { name: fullName(row.person) })}
	>
		{TEXT.meet}
	</Button>
);

const Dialogs = ({
	props,
	open,
	onClose,
}: {
	props: Props;
	open: Row["kind"] | undefined;
	onClose: () => void;
}) => {
	const dress = useTeamDress(props.team.tid);
	const teamName = `${props.team.region} ${props.team.name}`;
	const coachRecord = props.coach?.job;
	return (
		<>
			{props.owner ? (
				<MeetingDialog
					open={open === "owner"}
					onClose={onClose}
					person={props.owner}
					kind="owner"
					season={props.season}
					teamName={teamName}
				/>
			) : null}
			{props.coach ? (
				<MeetingDialog
					open={open === "coach"}
					onClose={onClose}
					person={props.coach}
					kind="coach"
					{...dress}
					season={props.season}
					teamName={teamName}
					record={
						coachRecord &&
						coachRecord.won + coachRecord.lost + coachRecord.tied > 0
							? coachRecord
							: undefined
					}
				/>
			) : null}
		</>
	);
};

// Whether to meet the owner or the head coach: how each sees you, when you last met, and one Meet action of the same style for both, which says why when no topic is open
export const MeetingsPanel = (props: Props) => {
	const [open, setOpen] = useState<Row["kind"]>();
	const [history, setHistory] = useState(false);
	return (
		<Panel
			title={TEXT.title}
			sub={TEXT.sub}
			actions={
				<Button variant="quiet" onClick={() => setHistory(true)}>
					{TEXT.history}
				</Button>
			}
			flush
		>
			<Table
				columns={COLUMNS}
				rows={rowsOf(props)}
				rowKey={(row) => row.kind}
				rowActions={(row) => (
					<MeetButton row={row} onMeet={() => setOpen(row.kind)} />
				)}
				empty={TEXT.empty}
			/>
			<Dialogs props={props} open={open} onClose={() => setOpen(undefined)} />
			<MeetingHistorySheet
				props={props}
				open={history}
				onClose={() => setHistory(false)}
			/>
		</Panel>
	);
};
