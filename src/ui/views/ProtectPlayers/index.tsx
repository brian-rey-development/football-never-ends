import type { View } from "@fne/contract";
import {
	Button,
	ExplorerLayout,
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

type StateProps = { props: Props; state: ProtectState };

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

const usePlayersTable = ({ props, state }: StateProps) => {
	const { challengeNoRatings } = useLocal(["challengeNoRatings"]);
	const columns = protectColumns(
		{
			protectedPids: state.protectedPids,
			canAdd: state.numRemaining > 0,
			onChange: state.protect,
		},
		!challengeNoRatings,
	);
	const sorted = useColumnSort(rowsOf(props.players), columns, {
		key: "pot",
		dir: "desc",
	});
	return { columns, ...sorted };
};

const PlayersPanel = (panel: StateProps) => {
	const { gender } = useLocal(["gender"]);
	const { columns, rows, sort } = usePlayersTable(panel);
	const instructions = fill(copy.protectPlayers.instructions, {
		pronoun: helpers.pronoun(gender, "him"),
	});
	return (
		<Panel
			title={copy.protectPlayers.players}
			sub={instructions}
			flush
			actions={<PlayerActions state={panel.state} />}
		>
			<Table
				dense
				columns={columns}
				rows={rows}
				rowKey={(p) => p.pid}
				sort={sort}
			/>
		</Panel>
	);
};

const StatusPanel = ({
	text,
	state,
}: {
	text: string;
	state: ProtectState;
}) => (
	<Panel title={copy.protectPlayers.status}>
		<Note text={text} />
		<FreeAgentNote shown={state.upcomingFreeAgents} />
	</Panel>
);

const Body = ({ props, state }: StateProps) => {
	if (props.expansionTeam) {
		return (
			<StatusPanel text={copy.protectPlayers.expansionTeam} state={state} />
		);
	}
	if (props.expansionDraft.numProtectedPlayers <= 0) {
		return <StatusPanel text={copy.protectPlayers.noProtected} state={state} />;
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

const factsOf = ({ props, state }: StateProps) => {
	const maxTaken = {
		label: copy.protectPlayers.facts.maxTaken,
		value: props.expansionDraft.numPerTeam ?? "???",
	};
	const remaining = {
		label: copy.protectPlayers.facts.remaining,
		value: state.numRemaining,
	};
	return props.expansionTeam ? [maxTaken] : [remaining, maxTaken];
};

const HeaderActions = ({ props, state }: StateProps) => (
	<>
		<Button
			variant="primary"
			busy={state.saving}
			disabled={!props.expansionTeam && state.numRemaining < 0}
			reason={fill(copy.protectPlayers.unavailable.overProtected, {
				over: -state.numRemaining,
			})}
			onClick={() => void state.start()}
		>
			{copy.protectPlayers.startExpansionDraft}
		</Button>
		<Button busy={state.saving} onClick={() => void state.cancel()}>
			{copy.protectPlayers.cancelExpansionDraft}
		</Button>
	</>
);

const ProtectPlayers = (props: Props) => {
	const state = useProtectPlayersState(props);
	return (
		<ExplorerLayout
			header={{
				title: copy.protectPlayers.title,
				meta: copy.protectPlayers.detail,
				facts: factsOf({ props, state }),
				actions: <HeaderActions props={props} state={state} />,
			}}
		>
			<Body props={props} state={state} />
		</ExplorerLayout>
	);
};

export default ProtectPlayers;
