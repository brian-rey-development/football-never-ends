import type { View } from "@fne/contract";
import { Button, FilterBar, SearchField, Select, WorkspacePane } from "@fne/ui";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { listColumns, rowAction } from "./columns.tsx";
import { ALL_POSITIONS, listed, nameOf, positionsOf } from "./model.ts";
import type { ExportPlayersState } from "./useExportPlayersState.ts";

type Props = { view: View<"exportPlayers">; state: ExportPlayersState };

const Filters = ({ view, state }: Props) => (
	<FilterBar
		search={
			<SearchField
				label={copy.exportPlayers.filters.search}
				placeholder={copy.exportPlayers.filters.search}
				value={state.filters.query}
				onChange={(query) => state.setFilters({ ...state.filters, query })}
			/>
		}
	>
		<Select
			aria-label={copy.terms.position.label}
			value={state.filters.pos}
			onChange={(e) =>
				state.setFilters({ ...state.filters, pos: e.target.value })
			}
		>
			<option value={ALL_POSITIONS}>
				{copy.exportPlayers.filters.allPositions}
			</option>
			{positionsOf(view.players).map((pos) => (
				<option key={pos} value={pos}>
					{pos}
				</option>
			))}
		</Select>
	</FilterBar>
);

const AddTicked = ({ state }: { state: ExportPlayersState }) => {
	const count = state.ticked.size;
	return (
		<Button
			busy={state.exporting}
			disabled={count === 0}
			reason={copy.exportPlayers.unavailable.noneSelected}
			onClick={state.addTicked}
		>
			{fill(copy.exportPlayers.addSelected, {
				count: helpers.numberWithCommas(count),
			})}
		</Button>
	);
};

export const Available = ({ view, state }: Props) => {
	const { challengeNoRatings } = useLocal(["challengeNoRatings"]);
	const table = useLeagueTable({
		name: "export-players-available",
		columns: listColumns({ season: view.season, challengeNoRatings }),
		rows: listed(state.available),
		rowKey: ({ p }) => p.pid,
		initialSort: { key: "player", dir: "asc" },
		resetKey: JSON.stringify(state.filters),
		empty: copy.exportPlayers.noMatches,
		check: {
			isChecked: ({ p }) => state.ticked.has(p.pid),
			onCheck: ({ p }, on) => state.tick(p.pid, on),
			allChecked:
				state.available.length > 0 &&
				state.available.every((p) => state.ticked.has(p.pid)),
			onCheckAll: state.tickAll,
			name: ({ p }) => nameOf(p),
		},
		rowActions: rowAction({
			label: copy.exportPlayers.add,
			tip: copy.exportPlayers.addTip,
			busy: state.exporting,
			onClick: (p) => state.add([p]),
		}),
	});
	return (
		<WorkspacePane
			title={copy.exportPlayers.panels.available}
			sub={fill(copy.exportPlayers.availableSub, {
				count: helpers.numberWithCommas(state.available.length),
			})}
			actions={<AddTicked state={state} />}
			toolbar={<Filters view={view} state={state} />}
			footer={table.pager}
		>
			{table.table}
		</WorkspacePane>
	);
};
