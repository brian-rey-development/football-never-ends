import type { ReactNode } from "react";
import type {
	MeetingApproach,
	MeetingChoice,
	MeetingCounterpart,
	MeetingOptions,
	MeetingTopicOption,
} from "../../../common/meetingsTypes.ts";
import { copy, fill } from "../../copy.ts";
import {
	Button,
	DialogFooter,
	Pairs,
	recordText,
	Select,
	Stack,
	Table,
	Text,
	type Column,
} from "@fne/ui";
import { messageFor } from "./message.ts";
import type { Draft } from "./useMeeting.ts";

export type MeetingPlayer = { pid: number; name: string; pos: string };

type StepProps = {
	options: MeetingOptions;
	draft: Draft;
	pickTopic: (option: MeetingTopicOption) => void;
};

type FormProps = StepProps & {
	setDraft: (draft: Draft) => void;
	players: readonly MeetingPlayer[];
	busy: boolean;
	onHold: () => void;
	onBack: () => void;
};

const optionOf = ({ options, draft }: StepProps) =>
	options.topics.find((t) => t.topic === draft.topic);

export const CHOICE_LABELS: Record<string, Record<string, string>> = {
	budget: copy.meetings.expenses,
	training: copy.training.foci,
	scheme: copy.staffTerms.offenseShort,
};

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
	<label>
		<Text tone="sub" as="p">
			{label}
		</Text>
		{children}
	</label>
);

type FieldProps = {
	option: MeetingTopicOption;
	draft: Draft;
	setDraft: (draft: Draft) => void;
	players?: readonly MeetingPlayer[];
};

const ChoiceField = ({ option, draft, setDraft }: FieldProps) => {
	const labels = CHOICE_LABELS[option.topic];
	if (!option.choices || !labels) {
		return null;
	}
	return (
		<Field label={copy.meetings.choice[option.topic as "budget"]}>
			<Select
				value={draft.choice}
				onChange={(e) =>
					setDraft({ ...draft, choice: e.target.value as MeetingChoice })
				}
			>
				{option.choices.map((choice) => (
					<option key={choice} value={choice}>
						{labels[choice]}
					</option>
				))}
			</Select>
		</Field>
	);
};

const PlayerField = ({ option, draft, setDraft, players = [] }: FieldProps) =>
	option.needsPlayer ? (
		<Field label={copy.meetings.player}>
			<Select
				value={draft.pid ?? ""}
				onChange={(e) => setDraft({ ...draft, pid: Number(e.target.value) })}
			>
				<option value="" disabled>
					{copy.meetings.player}
				</option>
				{players.map((p) => (
					<option key={p.pid} value={p.pid}>
						{`${p.pos} ${p.name}`}
					</option>
				))}
			</Select>
		</Field>
	) : null;

const approachNote = (approach: MeetingApproach, role: MeetingCounterpart) => {
	const notes = copy.meetings.approachNotes;
	if (approach === "ask") {
		return fill(notes.ask, { who: copy.meetings.who[role] });
	}
	return approach === "insist" && role === "owner"
		? notes.insistOwner
		: notes[approach];
};

const blockOf = (option: MeetingTopicOption, approach: MeetingApproach) =>
	option.approachBlocks?.[approach];

const approachColumns = (
	option: MeetingTopicOption,
	role: MeetingCounterpart,
): Column<MeetingApproach>[] => [
	{
		key: "approach",
		label: copy.meetings.columns.approach,
		align: "left",
		cell: (approach) => copy.meetings.approaches[approach],
	},
	{
		key: "note",
		label: copy.meetings.columns.approachNote,
		align: "left",
		fill: true,
		wrap: true,
		cell: (approach) => {
			const block = blockOf(option, approach);
			return block ? copy.meetings.blocks[block] : approachNote(approach, role);
		},
	},
];

const ApproachField = ({
	option,
	draft,
	setDraft,
	role,
}: FieldProps & { role: MeetingCounterpart }) => {
	const current = draft.approach ?? option.approaches[0];
	return (
		<Stack gap="xs">
			<Text tone="sub" as="p">
				{copy.meetings.approach}
			</Text>
			<Table
				dense
				columns={approachColumns(option, role)}
				rows={option.approaches}
				rowKey={(approach) => approach}
				selection={{
					isSelected: (approach) => approach === current,
					onSelect: (approach) => setDraft({ ...draft, approach }),
					canSelect: (approach) => blockOf(option, approach) === undefined,
				}}
			/>
		</Stack>
	);
};

const CASE = copy.meetings.coachCase;

// The owner's view of the coach before a firing is raised: tenure and results with this team
const CoachCaseFacts = ({ option }: { option: MeetingTopicOption }) => {
	const c = option.coachCase;
	return c ? (
		<Pairs
			rows={[
				{ label: CASE.since, value: String(c.since) },
				{ label: CASE.record, value: recordText(c.won, c.lost, c.tied) },
				{ label: CASE.playoffs, value: String(c.playoffs) },
			]}
		/>
	) : null;
};

const ready = (option: MeetingTopicOption | undefined, draft: Draft) =>
	option !== undefined &&
	option.available &&
	(draft.approach === undefined ||
		blockOf(option, draft.approach) === undefined) &&
	(!option.needsPlayer || draft.pid !== undefined);

const Preview = ({
	option,
	draft,
	players,
}: {
	option: MeetingTopicOption;
	draft: Draft;
	players: readonly MeetingPlayer[];
}) => {
	const message = messageFor({
		topic: option.topic,
		approach: draft.approach ?? option.approaches[0]!,
		choice: draft.choice,
		playerName: players.find((p) => p.pid === draft.pid)?.name,
	});
	return message ? (
		<Stack gap="xs">
			<Text tone="sub" as="p">
				{copy.meetings.message}
			</Text>
			<p>{`“${message}”`}</p>
		</Stack>
	) : null;
};

const Detail = ({
	option,
	draft,
	setDraft,
	players,
	role,
}: FieldProps & {
	players: readonly MeetingPlayer[];
	role: MeetingCounterpart;
}) => (
	<Stack>
		<Pairs
			rows={[
				{
					label: copy.meetings.chosenTopic,
					value: copy.meetings.topics[option.topic],
				},
			]}
		/>
		<CoachCaseFacts option={option} />
		<ChoiceField option={option} draft={draft} setDraft={setDraft} />
		<PlayerField
			option={option}
			draft={draft}
			setDraft={setDraft}
			players={players}
		/>
		<ApproachField
			option={option}
			draft={draft}
			setDraft={setDraft}
			role={role}
		/>
		<Preview option={option} draft={draft} players={players} />
	</Stack>
);

const topicColumns: Column<MeetingTopicOption>[] = [
	{
		key: "topic",
		label: copy.meetings.columns.topic,
		align: "left",
		cell: (option) => copy.meetings.topics[option.topic],
	},
	{
		key: "note",
		label: copy.meetings.columns.topicNote,
		align: "left",
		fill: true,
		wrap: true,
		cell: (option) =>
			option.reason
				? copy.meetings.blocks[option.reason]
				: copy.meetings.topicNotes[option.topic],
	},
];

const Topics = ({ options, draft, pickTopic }: StepProps) => (
	<Stack gap="xs">
		<Text tone="sub" as="p">
			{copy.meetings.discuss}
		</Text>
		<Table
			dense
			columns={topicColumns}
			rows={options.topics}
			rowKey={(option) => option.topic}
			selection={{
				isSelected: (option) => option.topic === draft.topic,
				onSelect: pickTopic,
				canSelect: (option) => option.available,
			}}
		/>
	</Stack>
);

// First step: the topic, with closed topics left in place and their reason in the note
export const TopicStep = (props: StepProps & { onContinue: () => void }) => {
	const option = optionOf(props);
	return (
		<>
			<Topics {...props} />
			<DialogFooter>
				<Button
					variant="primary"
					disabled={!option?.available}
					reason={
						option
							? copy.meetings.unavailable.topicClosed
							: copy.meetings.unavailable.noTopic
					}
					onClick={props.onContinue}
				>
					{copy.meetings.continue}
				</Button>
			</DialogFooter>
		</>
	);
};

const ConfigureFooter = (props: FormProps) => (
	<DialogFooter>
		<Button onClick={props.onBack}>{copy.meetings.back}</Button>
		<Button
			variant="primary"
			busy={props.busy}
			disabled={!ready(optionOf(props), props.draft)}
			reason={copy.meetings.unavailable.incomplete}
			onClick={props.onHold}
		>
			{copy.meetings.hold}
		</Button>
	</DialogFooter>
);

// Second step: how to raise the chosen topic and the words that will be said
export const ConfigureStep = (props: FormProps) => {
	const option = optionOf(props);
	return option?.available ? (
		<>
			<Detail
				option={option}
				draft={props.draft}
				setDraft={props.setDraft}
				players={props.players}
				role={props.options.role}
			/>
			<ConfigureFooter {...props} />
		</>
	) : null;
};
