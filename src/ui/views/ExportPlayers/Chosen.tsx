import {
	Button,
	Cluster,
	Panel,
	Table,
	Text,
	useColumnSort,
	usePages,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { listColumns, rowButton } from "./columns.tsx";
import { listed } from "./model.ts";
import type { ExportPlayersState } from "./useExportPlayersState.ts";

const PAGE_SIZE = 50;

const Actions = ({ state }: { state: ExportPlayersState }) => {
	const count = state.selected.length;
	const ticked = state.tickedChosen.size;
	return (
		<Cluster>
			<Button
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
				title={copy.exportPlayers.clearTip}
				busy={state.exporting}
				disabled={count === 0}
				reason={copy.exportPlayers.unavailable.noneChosen}
				onClick={state.clear}
			>
				{copy.exportPlayers.clear}
			</Button>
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
		</Cluster>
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
	const columns = listColumns({
		season,
		challengeNoRatings,
		numbered: true,
		ticked: state.tickedChosen,
		tick: state.tickChosen,
		locked: () => state.exporting,
		action: rowButton({
			label: copy.exportPlayers.remove,
			tip: copy.exportPlayers.removeTip,
			busy: state.exporting,
			onClick: (p) => state.remove(new Set([p.pid])),
		}),
	});
	const { sort, rows } = useColumnSort(
		listed(state.selected.map(({ p }) => p)),
		columns,
		{ key: "n", dir: "asc" },
	);
	const { shown, pager } = usePages(rows, PAGE_SIZE);
	return (
		<Panel
			span={6}
			title={copy.exportPlayers.panels.chosen}
			flush
			actions={<Actions state={state} />}
		>
			<Table
				columns={columns}
				rows={shown}
				rowKey={({ p }) => p.pid}
				sort={sort}
				empty={copy.exportPlayers.none}
			/>
			{pager}
			{state.error ? (
				<Text tone="worse" as="p">
					{fill(copy.exportPlayers.error, { message: state.error })}
				</Text>
			) : null}
		</Panel>
	);
};
