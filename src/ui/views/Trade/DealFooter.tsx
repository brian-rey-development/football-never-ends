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
	type Reason,
	Text,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import type { DealActions, DealState, Status } from "./deal.ts";

const P = copy.trade.proposal;

export type FooterProps = {
	status: Status;
	state: DealState;
	actions: DealActions;
	gm: TradeGm | undefined;
	canAsk: boolean;
	canPropose: boolean;
	// Why the submit button is unavailable, with the figures, and the screen that lifts it where there is one
	proposeReason: Reason;
	saveItem: MenuItem;
	extra: ReactNode;
	onReview: () => void;
};

const StatusLine = ({ status }: { status: Status }) => {
	if (status.kind === "empty") {
		return (
			<Text tone="sub" as="p">
				{P.emptyHint}
			</Text>
		);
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
			{status.blockers.map((blocker) => (
				<Text key={blocker.text} tone="sub" as="p">
					{blocker.detail}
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
			variant="quiet"
			disabled={props.status.kind === "empty"}
			reason={copy.trade.unavailable.emptyDeal}
			onClick={props.actions.clear}
		>
			{P.clear}
		</Button>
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
				props.status.kind === "blocked" && props.canAsk
					? props.proposeReason
					: blockedReason(props)
			}
			onClick={props.onReview}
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
