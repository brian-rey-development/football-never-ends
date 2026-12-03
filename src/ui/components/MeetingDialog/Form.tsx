import type { ReactNode } from "react";
import type {
	MeetingApproach,
	MeetingChoice,
	MeetingCounterpart,
	MeetingOptions,
	MeetingTopicOption,
} from "../../../common/meetingsTypes.ts";
import { copy, fill } from "../../copy.ts";
import { Button, recordText, Select } from "@fne/ui";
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

const TopicRow = ({
	option,
	checked,
	onPick,
}: {
	option: MeetingTopicOption;
	checked: boolean;
	onPick: () => void;
}) => (
	<li>
		<label
			className="st-topic ds-bleed-row"
			aria-disabled={!option.available}
			data-checked={checked}
		>
			<input
				type="radio"
				name="meeting-topic"
				checked={checked}
				disabled={!option.available}
				onChange={onPick}
			/>
			<span className="st-topic-name">
				{copy.meetings.topics[option.topic]}
			</span>
			<span className="st-topic-note">
				{option.reason
					? copy.meetings.blocks[option.reason]
					: copy.meetings.topicNotes[option.topic]}
			</span>
		</label>
	</li>
);

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
	<div className="st-field">
		<span className="st-field-label">{label}</span>
		{children}
	</div>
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

type ApproachProps = {
	option: MeetingTopicOption;
	approach: MeetingApproach;
	draft: Draft;
	setDraft: (draft: Draft) => void;
	role: MeetingCounterpart;
};

const blockOf = (option: MeetingTopicOption, approach: MeetingApproach) =>
	option.approachBlocks?.[approach];

const ApproachInput = ({
	option,
	approach,
	draft,
	setDraft,
}: ApproachProps) => (
	<input
		type="radio"
		name="meeting-approach"
		checked={(draft.approach ?? option.approaches[0]) === approach}
		disabled={blockOf(option, approach) !== undefined}
		onChange={() => setDraft({ ...draft, approach })}
	/>
);

const Approach = (props: ApproachProps) => {
	const { option, approach, role } = props;
	const block = blockOf(option, approach);
	return (
		<label className="st-approach" aria-disabled={block !== undefined}>
			<ApproachInput {...props} />
			<span className="st-approach-name">
				{copy.meetings.approaches[approach]}
			</span>
			<span className="st-approach-note">
				{block ? copy.meetings.blocks[block] : approachNote(approach, role)}
			</span>
		</label>
	);
};

const ApproachField = (props: FieldProps & { role: MeetingCounterpart }) => (
	<Field label={copy.meetings.approach}>
		<div role="radiogroup" aria-label={copy.meetings.approach}>
			{props.option.approaches.map((approach) => (
				<Approach key={approach} {...props} approach={approach} />
			))}
		</div>
	</Field>
);

const CASE = copy.meetings.coachCase;

// The owner's view of the coach before a firing is raised: tenure and results with this team
const CoachCaseFacts = ({ option }: { option: MeetingTopicOption }) => {
	const c = option.coachCase;
	return c ? (
		<p className="st-meeting-facts st-coach-case">
			<Fact label={CASE.since} value={String(c.since)} />
			<Fact label={CASE.record} value={recordText(c.won, c.lost, c.tied)} />
			<Fact label={CASE.playoffs} value={String(c.playoffs)} />
		</p>
	) : null;
};

const Fact = ({ label, value }: { label: string; value: string }) => (
	<span className="st-meeting-fact">
		{label} <strong>{value}</strong>
	</span>
);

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
		<div className="st-message">
			<span className="st-message-label">{copy.meetings.message}</span>
			<p className="st-message-text">{`“${message}”`}</p>
		</div>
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
	<div className="st-section">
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
	</div>
);

const Chosen = ({ option }: { option: MeetingTopicOption | undefined }) => (
	<p className="st-chosen">
		{option ? (
			<>
				{copy.meetings.chosenTopic}{" "}
				<strong>{copy.meetings.topics[option.topic]}</strong>
			</>
		) : null}
	</p>
);

const Topics = ({ options, draft, pickTopic }: StepProps) => (
	<div className="st-section">
		<h3 className="st-ask">{copy.meetings.discuss}</h3>
		<ul className="st-topics ds-bleed">
			{options.topics.map((t) => (
				<TopicRow
					key={t.topic}
					option={t}
					checked={t.topic === draft.topic}
					onPick={() => pickTopic(t)}
				/>
			))}
		</ul>
	</div>
);

// First step: the topic, with closed topics left in place and their reason in the note
export const TopicStep = (props: StepProps & { onContinue: () => void }) => {
	const option = optionOf(props);
	return (
		<>
			<Topics {...props} />
			<div className="st-footer st-footer-split">
				<Chosen option={option} />
				<Button
					variant="primary"
					disabled={!option?.available}
					onClick={props.onContinue}
				>
					{copy.meetings.continue}
				</Button>
			</div>
		</>
	);
};

const ConfigureFooter = (props: FormProps) => (
	<div className="st-footer st-footer-split">
		<Chosen option={optionOf(props)} />
		<div className="st-footer-actions">
			<Button onClick={props.onBack}>{copy.meetings.back}</Button>
			<Button
				variant="primary"
				disabled={props.busy || !ready(optionOf(props), props.draft)}
				onClick={props.onHold}
			>
				{copy.meetings.hold}
			</Button>
		</div>
	</div>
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
