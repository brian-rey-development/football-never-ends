import type {
	MeetingOutcome,
	MeetingRefusal,
	MeetingResult,
} from "../../../common/meetingsTypes.ts";
import { copy } from "../../copy.ts";
import {
	Button,
	DialogFooter,
	EmptyState,
	KeyValues,
	Text,
	type TextTone,
} from "@fne/ui";
import { CHOICE_LABELS, type MeetingPlayer } from "./Form.tsx";
import type { Draft } from "./useMeeting.ts";
import type { ReactNode } from "react";

type Ok = Extract<MeetingResult, { ok: true }>;
type Row = { label: string; value: ReactNode };

const REFUSALS: Record<MeetingRefusal, string> = {
	...copy.meetings.blocks,
	...copy.meetings.invalid,
};

const TONES: Record<MeetingOutcome, TextTone | undefined> = {
	agreed: "win",
	agreedReluctantly: undefined,
	refused: "loss",
	refusedAnnoyed: "loss",
};

const CHOICE_KINDS = ["budget", "training", "scheme"] as const;

const choiceRow = (held: Draft): Row[] => {
	const kind = CHOICE_KINDS.find((k) => k === held.topic);
	const label =
		held.choice === undefined || !kind
			? undefined
			: CHOICE_LABELS[kind]?.[held.choice];
	return kind && label
		? [{ label: copy.meetings.choice[kind], value: label }]
		: [];
};

const playerRow = (held: Draft, players: readonly MeetingPlayer[]): Row[] => {
	const player = players.find((p) => p.pid === held.pid);
	return held.topic === "askPlayer" && player
		? [{ label: copy.meetings.player, value: player.name }]
		: [];
};

const stanceRow = (result: Ok): Row[] =>
	result.stance
		? [
				{
					label: copy.meetings.result.stance,
					value: copy.meetings.stance[result.stance],
				},
			]
		: [];

const effectRow = (result: Ok): Row[] =>
	result.effect
		? [{ label: copy.meetings.result.effect, value: result.effect }]
		: [];

const outcomeRow = (result: Ok): Row => ({
	label: copy.meetings.result.outcome,
	value: (
		<Text tone={TONES[result.outcome]}>
			{copy.meetings.outcomes[result.outcome]}
		</Text>
	),
});

const rowsOf = (
	result: Ok,
	held: Draft,
	players: readonly MeetingPlayer[],
): Row[] => [
	outcomeRow(result),
	...choiceRow(held),
	...playerRow(held, players),
	...stanceRow(result),
	...effectRow(result),
	{
		label: copy.meetings.result.relationship,
		value: copy.staffTerms.relationship[result.relationship],
	},
];

export const Response = ({
	result,
	held,
	players,
	onAgain,
	onDone,
}: {
	result: MeetingResult;
	held: Draft;
	players: readonly MeetingPlayer[];
	onAgain: () => void;
	onDone: () => void;
}) => (
	<>
		{result.ok ? (
			<KeyValues items={rowsOf(result, held, players)} />
		) : (
			<EmptyState>{REFUSALS[result.reason]}</EmptyState>
		)}
		<DialogFooter>
			<Button onClick={onAgain}>{copy.meetings.again}</Button>
			<Button variant="primary" onClick={onDone}>
				{copy.meetings.done}
			</Button>
		</DialogFooter>
	</>
);
