import type {
	MeetingOutcome,
	MeetingRefusal,
	MeetingResult,
} from "../../../common/meetingsTypes.ts";
import { copy } from "../../copy.ts";
import { Button, EmptyState } from "@fne/ui";
import { CHOICE_LABELS, type MeetingPlayer } from "./Form.tsx";
import type { Draft } from "./useMeeting.ts";

type Ok = Extract<MeetingResult, { ok: true }>;
type Row = { label: string; value: string; tone?: string };

const REFUSALS: Record<MeetingRefusal, string> = {
	...copy.meetings.blocks,
	...copy.meetings.invalid,
};

const TONES: Record<MeetingOutcome, string> = {
	agreed: "agreed",
	agreedReluctantly: "reluctant",
	refused: "refused",
	refusedAnnoyed: "refused",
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
	value: copy.meetings.outcomes[result.outcome],
	tone: TONES[result.outcome],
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

const Rows = ({ rows }: { rows: Row[] }) => (
	<dl className="st-result">
		{rows.map((row) => (
			<div key={row.label}>
				<dt>{row.label}</dt>
				<dd data-tone={row.tone}>{row.value}</dd>
			</div>
		))}
	</dl>
);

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
			<div className="st-section">
				<Rows rows={rowsOf(result, held, players)} />
			</div>
		) : (
			<div className="st-section">
				<EmptyState>{REFUSALS[result.reason]}</EmptyState>
			</div>
		)}
		<div className="st-footer">
			<Button onClick={onAgain}>{copy.meetings.again}</Button>
			<Button variant="primary" onClick={onDone}>
				{copy.meetings.done}
			</Button>
		</div>
	</>
);
