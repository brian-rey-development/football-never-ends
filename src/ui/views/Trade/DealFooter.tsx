import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import type { ReactNode } from "react";
import type { TradeGm } from "@fne/football";
import {
	Button,
	Cluster,
	DealBar,
	PersonLine,
	Stack,
	TextButton,
	type MenuItem,
	Text,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import type { DealActions, DealState } from "./Proposal.tsx";

const P = copy.trade.proposal;

export type Status =
	| { kind: "empty" }
	| { kind: "ready" }
	| { kind: "blocked"; reasons: ReactNode[] };

export type FooterProps = {
	status: Status;
	state: DealState;
	actions: DealActions;
	gm: TradeGm | undefined;
	canAsk: boolean;
	canPropose: boolean;
	saveItem: MenuItem;
	extra: ReactNode;
};

const StatusLine = ({ status }: { status: Status }) => {
	if (status.kind === "empty") {
		return null;
	}
	if (status.kind === "ready") {
		return (
			<p>
				<strong>{P.status.ready}</strong>
			</p>
		);
	}
	return (
		<>
			<Text tone="worse" as="p">
				<strong>{P.status.blocked}</strong>
			</Text>
			{status.reasons.map((reason, i) => (
				<Text key={i} tone="sub" as="p">
					{reason}
				</Text>
			))}
		</>
	);
};

const responseText = (state: DealState) => {
	if (state.asking) {
		return <Text tone="muted">{copy.trade.askingAround}</Text>;
	}
	return state.accepted ? (
		<Text tone="better">{state.message}</Text>
	) : (
		state.message
	);
};

// The other front office's answer exists only once an offer or a counter request went out, so nothing stands in its place before
const Response = ({ gm, state, actions }: FooterProps) =>
	state.asking || state.message ? (
		<Stack gap="xs">
			<Text tone="sub" as="p">
				{P.response.label}
			</Text>
			<PersonLine
				top
				media={
					gm ? <Avatar kind="staff" post="gm" person={gm} frame="sm" /> : null
				}
			>
				{responseText(state)}{" "}
				{state.canUndo ? (
					<TextButton onClick={actions.undo}>
						{copy.trade.deal.undoChanges}
					</TextButton>
				) : null}
			</PersonLine>
		</Stack>
	) : null;

const blockedReason = (props: FooterProps) =>
	props.canAsk
		? copy.trade.unavailable.emptyDeal
		: copy.trade.unavailable.closed;

const DealButtons = (props: FooterProps) => (
	<Cluster gap="sm">
		<Button
			busy={props.state.asking}
			disabled={!props.canAsk || props.status.kind === "empty"}
			reason={blockedReason(props)}
			onClick={props.actions.ask}
		>
			{copy.trade.deal.counter}
		</Button>
		<Button
			disabled={props.saveItem.disabled ?? false}
			reason={copy.trade.unavailable.emptyDeal}
			onClick={props.saveItem.onSelect}
		>
			{props.saveItem.label}
		</Button>
		<Button
			variant="primary"
			disabled={!props.canPropose}
			reason={
				props.canAsk && props.status.kind !== "empty"
					? copy.trade.unavailable.dealProblems
					: blockedReason(props)
			}
			onClick={props.actions.propose}
		>
			{copy.trade.deal.propose}
		</Button>
	</Cluster>
);

// Whether the offer can go out and why not, the answer once there is one, and the actions on the right
export const DealFooter = (props: FooterProps) => (
	<DealBar
		verdict={
			<>
				<StatusLine status={props.status} />
				<Response {...props} />
			</>
		}
		actions={<DealButtons {...props} />}
		extra={props.extra}
	/>
);
