import { useState, type ReactNode } from "react";
import type { View } from "@fne/contract";
import {
	Button,
	Cluster,
	DecisionFlowLayout,
	Dialog,
	EmptyState,
	SectionHeading,
	Stack,
	Table,
	Text,
} from "@fne/ui";
import { PHASE } from "../../../common/constants.ts";
import { copy, fill } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { focusOnMount } from "../../util/refCallbacks.ts";
import { fantasyColumns, type OrderRow } from "./columns.tsx";
import {
	useFantasyDraftState,
	type FantasyDraftState,
} from "./useFantasyDraftState.ts";

type Props = View<"fantasyDraft">;

const rowsOf = (teams: Props["teams"], order: number[]): OrderRow[] =>
	order.flatMap((tid, i) => {
		const team = teams.find((t) => t.tid === tid);
		return team ? [{ team, slot: i + 1 }] : [];
	});

const Order = ({
	teams,
	state,
}: {
	teams: Props["teams"];
	state: FantasyDraftState;
}) => {
	const { userTids } = useLocal(["userTids"]);
	return (
		<Stack gap="md">
			<Cluster spread>
				<div>
					<SectionHeading>{copy.fantasyDraft.order}</SectionHeading>
					<Text tone="sub" as="p">
						{copy.fantasyDraft.orderSub}
					</Text>
				</div>
				<Button onClick={state.randomize}>{copy.fantasyDraft.randomize}</Button>
			</Cluster>
			<Table
				dense
				columns={fantasyColumns}
				rows={rowsOf(teams, state.order)}
				rowKey={({ team }) => team.tid}
				isSubject={({ team }) => userTids.includes(team.tid)}
				reorder={{
					handleLabel: ({ team }) => `${team.region} ${team.name}`,
					onReorder: (next) => state.setOrder(next.map(({ team }) => team.tid)),
				}}
			/>
		</Stack>
	);
};

const ConfirmStart = ({
	open,
	teams,
	onClose,
	onConfirm,
}: {
	open: boolean;
	teams: number;
	onClose: () => void;
	onConfirm: () => void;
}) => (
	<Dialog
		open={open}
		onClose={onClose}
		size="md"
		title={copy.fantasyDraft.confirm.title}
		footer={
			<>
				<Button onClick={onClose}>{copy.fantasyDraft.confirm.cancel}</Button>
				<Button variant="primary" ref={focusOnMount} onClick={onConfirm}>
					{copy.fantasyDraft.start}
				</Button>
			</>
		}
	>
		<Stack gap="sm">
			<Text tone={undefined} as="p">
				{fill(copy.fantasyDraft.confirm.body, { teams })}
			</Text>
			<Text tone="worse" as="p">
				{copy.fantasyDraft.confirm.noGoingBack}
			</Text>
		</Stack>
	</Dialog>
);

const Start = ({
	state,
	teams,
}: {
	state: FantasyDraftState;
	teams: number;
}) => {
	const [asking, setAsking] = useState(false);
	return (
		<>
			<Button
				variant="primary"
				busy={state.starting}
				onClick={() => setAsking(true)}
			>
				{copy.fantasyDraft.start}
			</Button>
			<ConfirmStart
				open={asking}
				teams={teams}
				onClose={() => setAsking(false)}
				onConfirm={() => {
					setAsking(false);
					state.start();
				}}
			/>
		</>
	);
};

const Frame = ({
	meta,
	actions,
	children,
}: {
	meta?: string;
	actions: ReactNode;
	children: ReactNode;
}) => (
	<DecisionFlowLayout
		header={{ title: copy.fantasyDraft.title, meta }}
		actions={actions}
	>
		{children}
	</DecisionFlowLayout>
);

const FantasyDraft = ({ teams }: Props) => {
	const { phase } = useLocal(["phase"]);
	const state = useFantasyDraftState(teams.map((t) => t.tid));
	if (phase === PHASE.DRAFT) {
		return (
			<Frame actions={null}>
				<EmptyState>{copy.fantasyDraft.draftInProgress}</EmptyState>
			</Frame>
		);
	}
	return (
		<Frame
			meta={copy.fantasyDraft.detail}
			actions={<Start state={state} teams={teams.length} />}
		>
			<Stack gap="lg">
				<Text tone={undefined} as="p">
					{copy.fantasyDraft.intro}
				</Text>
				<Order teams={teams} state={state} />
				<Text tone="worse" as="p">
					{copy.fantasyDraft.fairness}
				</Text>
			</Stack>
		</Frame>
	);
};

export default FantasyDraft;
