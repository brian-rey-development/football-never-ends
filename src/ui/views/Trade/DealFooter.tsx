import { Avatar } from "../../components/domain/avatar/Avatar.tsx";
import type { ReactNode } from "react";
import type { TradeGm } from "@fne/football";
import { Button, Cluster, TextButton, type MenuItem, Text } from "@fne/ui";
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
		return <p className="tc-status">{P.status.ready}</p>;
	}
	return (
		<>
			<p className="tc-status ds-worse">{P.status.blocked}</p>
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
		<span className="ds-better">{state.message}</span>
	) : (
		state.message
	);
};

// The other front office's answer exists only once an offer or a counter request went out, so nothing stands in its place before
const Response = ({ gm, state, actions }: FooterProps) =>
	state.asking || state.message ? (
		<div className="tc-response">
			<Text tone="sub" as="p">
				{P.response.label}
			</Text>
			<p className="ds-person">
				{gm ? <Avatar kind="staff" post="gm" person={gm} frame="sm" /> : null}
				<span>
					{responseText(state)}{" "}
					{state.canUndo ? (
						<TextButton onClick={actions.undo}>
							{copy.trade.deal.undoChanges}
						</TextButton>
					) : null}
				</span>
			</p>
		</div>
	) : null;

const DealButtons = (props: FooterProps) => (
	<Cluster gap="sm">
		<Button
			disabled={
				!props.canAsk || props.status.kind === "empty" || props.state.asking
			}
			onClick={props.actions.ask}
		>
			{copy.trade.deal.counter}
		</Button>
		<Button
			disabled={props.saveItem.disabled}
			onClick={props.saveItem.onSelect}
		>
			{props.saveItem.label}
		</Button>
		<Button
			variant="primary"
			disabled={!props.canPropose}
			onClick={props.actions.propose}
		>
			{copy.trade.deal.propose}
		</Button>
	</Cluster>
);

// Whether the offer can go out and why not, the answer once there is one, and the actions on the right
export const DealFooter = (props: FooterProps) => (
	<div className="tc-footer">
		<div className="tc-verdict">
			<StatusLine status={props.status} />
			<Response {...props} />
		</div>
		<DealButtons {...props} />
		{props.extra}
	</div>
);
