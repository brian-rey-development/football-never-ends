import { Button, Cluster, Text, WorkspacePane } from "@fne/ui";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { listColumns, rowAction } from "./columns.tsx";
import { listed, nameOf } from "./model.ts";
import type { ExportPlayersState } from "./useExportPlayersState.ts";

const Toolbar = ({ state }: { state: ExportPlayersState }) => {
	const count = state.selected.length;
	const ticked = state.tickedChosen.size;
	return (
		<Cluster>
			<Button
				variant="quiet"
				busy={state.exporting}
				disabled={ticked === 0}
				reason={copy.exportPlayers.unavailable.noneSelected}
				onClick={state.removeTicked}
			>
				{fill(copy.exportPlayers.removeSelected, {
					count: helpers.numberWithCommas(ticked),
				})}
			</Button>
			<Button
				variant="quiet"
				title={copy.exportPlayers.clearTip}
				busy={state.exporting}
				disabled={count === 0}
				reason={copy.exportPlayers.unavailable.noneChosen}
				onClick={state.clear}
			>
				{copy.exportPlayers.clear}
			</Button>
		</Cluster>
	);
};

const ExportButton = ({ state }: { state: ExportPlayersState }) => {
	const count = state.selected.length;
	return (
		<Button
			variant="primary"
			busy={state.exporting}
			disabled={count === 0}
			reason={copy.exportPlayers.unavailable.noneChosen}
			onClick={() => void state.runExport()}
		>
			{state.exporting
				? copy.exportPlayers.exporting
				: fill(
						count === 1
							? copy.exportPlayers.exportCount
							: copy.exportPlayers.exportCountPlural,
						{ count },
					)}
		</Button>
	);
};

export const Chosen = ({
	season,
	state,
}: {
	season: number;
	state: ExportPlayersState;
}) => {
	const { challengeNoRatings } = useLocal(["challengeNoRatings"]);
	const players = state.selected.map(({ p }) => p);
	const table = useLeagueTable({
		name: "export-players-chosen",
		columns: listColumns({ season, challengeNoRatings, numbered: true }),
		rows: listed(players),
		rowKey: ({ p }) => p.pid,
		initialSort: { key: "n", dir: "asc" },
		empty: copy.exportPlayers.none,
		check: {
			isChecked: ({ p }) => state.tickedChosen.has(p.pid),
			onCheck: ({ p }, on) => state.tickChosen(p.pid, on),
			allChecked:
				players.length > 0 &&
				players.every((p) => state.tickedChosen.has(p.pid)),
			onCheckAll: state.tickAllChosen,
			name: ({ p }) => nameOf(p),
		},
		rowActions: rowAction({
			label: copy.exportPlayers.remove,
			tip: copy.exportPlayers.removeTip,
			busy: state.exporting,
			onClick: (p) => state.remove(new Set([p.pid])),
		}),
	});
	return (
		<WorkspacePane
			title={copy.exportPlayers.panels.chosen}
			sub={fill(copy.exportPlayers.chosenSub, {
				count: helpers.numberWithCommas(players.length),
			})}
			actions={<ExportButton state={state} />}
			toolbar={<Toolbar state={state} />}
			footer={
				<>
					<Text tone="sub">{copy.exportPlayers.consequence}</Text>
					{table.pager}
				</>
			}
		>
			{table.table}
			{state.error ? (
				<Text tone="worse" as="p">
					{fill(copy.exportPlayers.error, { message: state.error })}
				</Text>
			) : null}
		</WorkspacePane>
	);
};
