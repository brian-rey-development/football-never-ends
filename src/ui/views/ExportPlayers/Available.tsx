import type { View } from "@fne/contract";
import {
	Button,
	FilterBar,
	Panel,
	SearchField,
	Select,
	TextButton,
	Table,
	useColumnSort,
	usePages,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { listColumns, rowButton } from "./columns.tsx";
import { ALL_POSITIONS, listed, positionsOf } from "./model.ts";
import type { ExportPlayersState } from "./useExportPlayersState.ts";

const PAGE_SIZE = 50;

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
		<TickAll state={state} />
	</FilterBar>
);

const TickAll = ({ state }: { state: ExportPlayersState }) => {
	const all =
		state.availableCount > 0 && state.ticked.size >= state.availableCount;
	return (
		<TextButton
			disabled={state.availableCount === 0}
			onClick={() => state.tickAll(!all)}
		>
			{all
				? copy.exportPlayers.clearSelection
				: fill(copy.exportPlayers.selectAll, {
						count: helpers.numberWithCommas(state.availableCount),
					})}
		</TextButton>
	);
};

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
	const columns = listColumns({
		season: view.season,
		challengeNoRatings,
		ticked: state.ticked,
		tick: state.tick,
		locked: (p) => state.chosenPids.has(p.pid) || state.exporting,
		action: rowButton({
			label: copy.exportPlayers.add,
			tip: copy.exportPlayers.addTip,
			busy: state.exporting,
			blocked: (p) =>
				state.chosenPids.has(p.pid)
					? copy.exportPlayers.unavailable.alreadyChosen
					: undefined,
			onClick: (p) => state.add([p]),
		}),
	});
	const { sort, rows } = useColumnSort(listed(state.matching), columns, {
		key: "player",
		dir: "asc",
	});
	const { shown, pager } = usePages(
		rows,
		PAGE_SIZE,
		JSON.stringify(state.filters),
	);
	return (
		<Panel
			span={6}
			title={copy.exportPlayers.panels.available}
			flush
			actions={<AddTicked state={state} />}
		>
			<Filters view={view} state={state} />
			<Table
				columns={columns}
				rows={shown}
				rowKey={({ p }) => p.pid}
				sort={sort}
				empty={copy.exportPlayers.noMatches}
			/>
			{pager}
		</Panel>
	);
};
