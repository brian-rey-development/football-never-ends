import { Button, Panel, Table, useColumnSort, usePages } from "@fne/ui";
import { PLAYER } from "../../../common/constants.ts";
import { orderBy } from "../../../common/utils.ts";
import { copy, fill } from "../../copy.ts";
import { confirm } from "../../util/confirm.tsx";
import { toWorker } from "../../util/toWorker.ts";
import { retiredColumns, type RetiredActions } from "./retiredColumns.tsx";
import { RetiredNumberDialog } from "./RetiredNumberDialog.tsx";
import type { FranchisePlayer, RetiredRow } from "./model.ts";
import { useRetiredNumberForm } from "./useRetiredNumberForm.ts";

const PAGE_SIZE = 25;
const RETIRED = copy.teamHistory.retiredJerseys;

type Props = {
	rows: RetiredRow[];
	players: FranchisePlayer[];
	tid: number;
	season: number;
	canEdit: boolean;
};

const retiredPlayers = (players: FranchisePlayer[]) =>
	orderBy(
		players.filter((p) => p.tid === PLAYER.RETIRED),
		["lastName", "firstName"],
	);

const unretire = async (tid: number, row: RetiredRow) => {
	const proceed = await confirm(
		fill(RETIRED.unretireConfirm, { number: row.number }),
		{ okText: RETIRED.unretire },
	);
	if (proceed) {
		await toWorker("main", "retiredJerseyNumberDelete", {
			tid,
			i: row.index,
		});
	}
};

const NumbersTable = ({
	rows,
	actions,
}: {
	rows: RetiredRow[];
	actions: RetiredActions | undefined;
}) => {
	const columns = retiredColumns(actions);
	const { sort, rows: sorted } = useColumnSort(rows, columns, {
		key: "retired",
		dir: "asc",
	});
	const { shown, pager } = usePages(sorted, PAGE_SIZE);
	return (
		<>
			<Table
				columns={columns}
				rows={shown}
				rowKey={(row) => row.index}
				sort={sort}
				dense
				empty={copy.teamHistory.noNumbersRetired}
			/>
			{pager}
		</>
	);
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
	const actions = canEdit
		? { edit: state.startEdit, remove: (row: RetiredRow) => unretire(tid, row) }
		: undefined;
	return (
		<Panel
			title={copy.teamHistory.retiredNumbers}
			span={12}
			flush
			actions={
				canEdit ? (
					<Button onClick={state.startAdd}>{RETIRED.add}</Button>
				) : undefined
			}
		>
			<NumbersTable rows={rows} actions={actions} />
			<RetiredNumberDialog state={state} players={candidates} />
		</Panel>
	);
};
