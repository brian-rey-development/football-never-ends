import { Button, Panel, TextButton } from "@fne/ui";
import { PLAYER } from "../../../common/constants.ts";
import { orderBy } from "../../../common/utils.ts";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { copy, fill } from "../../copy.ts";
import { confirm } from "../../util/confirm.tsx";
import { toWorker } from "../../util/toWorker.ts";
import { retiredColumns } from "./retiredColumns.tsx";
import { RetiredNumberDialog } from "./RetiredNumberDialog.tsx";
import type { FranchisePlayer, RetiredRow } from "./model.ts";
import { useRetiredNumberForm } from "./useRetiredNumberForm.ts";

const RETIRED = copy.teamHistory.retiredJerseys;

type Props = {
	rows: RetiredRow[];
	players: readonly FranchisePlayer[];
	tid: number;
	season: number;
	canEdit: boolean;
};

const retiredPlayers = (players: readonly FranchisePlayer[]) =>
	orderBy(
		players.filter((p) => p.tid === PLAYER.RETIRED),
		["lastName", "firstName"],
	);

const unretire = async (tid: number, row: RetiredRow) => {
	const proceed = await confirm(
		fill(RETIRED.unretireConfirm, { number: row.number }),
		{
			okText: RETIRED.unretire,
		},
	);
	if (proceed) {
		await toWorker("main", "retiredJerseyNumberDelete", {
			tid,
			i: row.index,
		});
	}
};

export const RetiredNumbers = ({
	rows,
	players,
	tid,
	season,
	canEdit,
}: Props) => {
	const candidates = retiredPlayers(players);
	const state = useRetiredNumberForm({
		tid,
		season,
		firstPid: candidates[0]?.pid,
	});
	const table = useLeagueTable({
		name: "team-history-retired",
		columns: retiredColumns,
		rows,
		rowKey: (row) => row.index,
		initialSort: { key: "retired", dir: "asc" },
		rowActions: canEdit
			? (row) => (
					<>
						<TextButton onClick={() => state.startEdit(row)}>
							{RETIRED.editRow}
						</TextButton>{" "}
						<TextButton onClick={() => void unretire(tid, row)}>
							{RETIRED.deleteRow}
						</TextButton>
					</>
				)
			: undefined,
		empty: copy.teamHistory.noNumbersRetired,
	});
	return (
		<Panel
			title={copy.teamHistory.retiredNumbers}
			flush
			actions={
				canEdit ? (
					<Button onClick={state.startAdd}>{RETIRED.add}</Button>
				) : undefined
			}
		>
			{table.body}
			<RetiredNumberDialog state={state} players={candidates} />
		</Panel>
	);
};
