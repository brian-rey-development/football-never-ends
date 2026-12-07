import { Button, Panel, Table, type Column, type SortState } from "@fne/ui";
import type { NoteInfo } from "../../../common/noteInfo.ts";
import { showUndoNotification } from "../../components/UndoNotification.tsx";
import { copy, fill } from "../../copy.ts";
import { toWorker } from "../../util/toWorker.ts";
import { useAction } from "../../util/useAction.ts";
import { useNotesList } from "./useNotesState.ts";

type Props<Row> = {
	type: NoteInfo["type"];
	rows: readonly Row[];
	query: string;
	columns: readonly Column<Row>[];
	rowKey: (row: Row) => string | number;
	searchText: (row: Row) => string;
	initialSort: SortState;
	isSubject?: (row: Row) => boolean;
};

const ClearButton = ({
	type,
	count,
}: {
	type: NoteInfo["type"];
	count: number;
}) => {
	const { busy, run } = useAction();
	const name = copy.notes.typeNames[type];
	const clear = () =>
		run(async () => {
			const undoKey = await toWorker("main", "clearNotes", type);
			showUndoNotification({
				undoKey,
				title: fill(copy.notes.cleared, { type: name }),
			});
		});
	return (
		<Button
			busy={busy}
			disabled={count === 0}
			reason={fill(copy.notes.noneToClear, { type: name })}
			onClick={() => void clear()}
		>
			{fill(copy.notes.clear, { type: name })}
		</Button>
	);
};

export const NotesPanel = <Row,>({
	type,
	rows,
	query,
	columns,
	rowKey,
	searchText,
	initialSort,
	isSubject,
}: Props<Row>) => {
	const list = useNotesList({
		rows,
		columns,
		query,
		searchText,
		initialSort,
	});
	const empty = list.total === 0 ? copy.notes.empty[type] : copy.notes.noMatch;
	return (
		<Panel
			title={copy.notes.panelTitles[type]}
			sub={fill(copy.notes.count, { count: list.matching })}
			actions={<ClearButton type={type} count={list.total} />}
			flush={list.matching > 0}
		>
			<Table
				columns={[...columns]}
				rows={list.shown}
				rowKey={rowKey}
				sort={list.sort}
				isSubject={isSubject}
				empty={empty}
			/>
			{list.pager}
		</Panel>
	);
};
