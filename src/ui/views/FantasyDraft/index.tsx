import type { View } from "@fne/contract";
import { Button, Grid, Page, PageHeader, Panel, Table, Text } from "@fne/ui";
import { PHASE } from "../../../common/constants.ts";
import { copy } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { richInline } from "../../util/richText.tsx";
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

const OrderPanel = ({
	teams,
	state,
}: {
	teams: Props["teams"];
	state: FantasyDraftState;
}) => {
	const { userTids } = useLocal(["userTids"]);
	return (
		<Panel
			title={copy.fantasyDraft.order}
			sub={copy.fantasyDraft.orderSub}
			span={7}
			flush
			actions={
				<Button disabled={state.starting} onClick={state.randomize}>
					{copy.fantasyDraft.randomize}
				</Button>
			}
		>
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
		</Panel>
	);
};

const RulesPanel = () => (
	<Panel title={copy.fantasyDraft.rules} span={5}>
		<Text tone={undefined} as="p">
			{copy.fantasyDraft.intro}
		</Text>
		<Text tone={undefined} as="p">
			{copy.fantasyDraft.fairness}
		</Text>
		<Text tone="alert" as="p">
			{richInline(copy.fantasyDraft.warning)}
		</Text>
	</Panel>
);

const FantasyDraft = ({ teams }: Props) => {
	const { phase } = useLocal(["phase"]);
	const state = useFantasyDraftState(teams.map((t) => t.tid));
	if (phase === PHASE.DRAFT) {
		return (
			<Page>
				<PageHeader title={copy.fantasyDraft.title} />
				<Panel title={copy.fantasyDraft.errorHeading}>
					<Text tone={undefined} as="p">
						{copy.fantasyDraft.draftInProgress}
					</Text>
				</Panel>
			</Page>
		);
	}
	return (
		<Page>
			<PageHeader
				title={copy.fantasyDraft.title}
				meta={copy.fantasyDraft.detail}
				actions={
					<Button
						variant="primary"
						disabled={state.starting}
						onClick={state.start}
					>
						{copy.fantasyDraft.start}
					</Button>
				}
			/>
			<Grid>
				<OrderPanel teams={teams} state={state} />
				<RulesPanel />
			</Grid>
		</Page>
	);
};

export default FantasyDraft;
