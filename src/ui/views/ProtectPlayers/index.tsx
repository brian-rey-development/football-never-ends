import type { View } from "@fne/contract";
import {
	Button,
	Grid,
	Page,
	PageHeader,
	Panel,
	Table,
	Text,
	useColumnSort,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { protectColumns, rowsOf } from "./columns.tsx";
import {
	useProtectPlayersState,
	type ProtectState,
} from "./useProtectPlayersState.ts";

type Props = View<"protectPlayers">;

const Note = ({ text }: { text: string }) => (
	<Text tone={undefined} as="p">
		{text}
	</Text>
);

const FreeAgentNote = ({ shown }: { shown: boolean }) =>
	shown ? (
		<Note
			text={`${copy.protectPlayers.upcomingFreeAgents} ${copy.protectPlayers.upcomingFreeAgentsDrafted}`}
		/>
	) : null;

const PlayersPanel = ({
	props,
	state,
}: {
	props: Props;
	state: ProtectState;
}) => {
	const { challengeNoRatings, gender } = useLocal([
		"challengeNoRatings",
		"gender",
	]);
	const columns = protectColumns(
		{
			protectedPids: state.protectedPids,
			canAdd: state.numRemaining > 0,
			onChange: state.protect,
		},
		!challengeNoRatings,
	);
	const rows = rowsOf(props.players);
	const sorted = useColumnSort(rows, columns, { key: "pot", dir: "desc" });
	return (
		<Panel
			title={copy.protectPlayers.players}
			sub={fill(copy.protectPlayers.instructions, {
				pronoun: helpers.pronoun(gender, "him"),
			})}
			flush
			actions={<PlayerActions state={state} />}
		>
			<Table
				dense
				columns={columns}
				rows={sorted.rows}
				rowKey={(p) => p.pid}
				sort={sorted.sort}
			/>
		</Panel>
	);
};

const PlayerActions = ({ state }: { state: ProtectState }) => (
	<>
		<Button onClick={() => void state.autoProtect()}>
			{copy.protectPlayers.autoSelect}
		</Button>
		<Button onClick={() => void state.protect([])}>
			{copy.protectPlayers.clear}
		</Button>
	</>
);

const Body = ({ props, state }: { props: Props; state: ProtectState }) => {
	const { expansionDraft, expansionTeam } = props;
	if (expansionTeam) {
		return (
			<Panel title={copy.protectPlayers.status}>
				<Note text={copy.protectPlayers.expansionTeam} />
				<FreeAgentNote shown={state.upcomingFreeAgents} />
			</Panel>
		);
	}
	if (expansionDraft.numProtectedPlayers <= 0) {
		return (
			<Panel title={copy.protectPlayers.status}>
				<Note text={copy.protectPlayers.noProtected} />
				<FreeAgentNote shown={state.upcomingFreeAgents} />
			</Panel>
		);
	}
	if (state.spectator) {
		return (
			<Panel title={copy.protectPlayers.status}>
				<Note text={copy.protectPlayers.spectator} />
			</Panel>
		);
	}
	return <PlayersPanel props={props} state={state} />;
};

const factsOf = (props: Props, state: ProtectState) =>
	props.expansionTeam
		? [
				{
					label: copy.protectPlayers.facts.maxTaken,
					value: props.expansionDraft.numPerTeam ?? "???",
				},
			]
		: [
				{
					label: copy.protectPlayers.facts.remaining,
					value: state.numRemaining,
				},
				{
					label: copy.protectPlayers.facts.maxTaken,
					value: props.expansionDraft.numPerTeam ?? "???",
				},
			];

const ProtectPlayers = (props: Props) => {
	const state = useProtectPlayersState(props);
	return (
		<Page>
			<PageHeader
				title={copy.protectPlayers.title}
				meta={copy.protectPlayers.detail}
				facts={factsOf(props, state)}
				actions={
					<>
						<Button
							variant="primary"
							disabled={
								(!props.expansionTeam && state.numRemaining < 0) || state.saving
							}
							onClick={() => void state.start()}
						>
							{copy.protectPlayers.startExpansionDraft}
						</Button>
						<Button disabled={state.saving} onClick={() => void state.cancel()}>
							{copy.protectPlayers.cancelExpansionDraft}
						</Button>
					</>
				}
			/>
			<Grid>
				<Body props={props} state={state} />
			</Grid>
		</Page>
	);
};

export default ProtectPlayers;
