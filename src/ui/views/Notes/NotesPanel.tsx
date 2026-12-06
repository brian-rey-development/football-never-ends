import {
	Button,
	FilterBar,
	Panel,
	SearchField,
	Table,
	type Column,
	type SortState,
} from "@fne/ui";
import type { NoteInfo } from "../../../common/noteInfo.ts";
import { showUndoNotification } from "../../components/UndoNotification.tsx";
import { copy, fill } from "../../copy.ts";
import { toWorker } from "../../util/toWorker.ts";
import { useAction } from "../../util/useAction.ts";
import { useNotesList } from "./useNotesState.ts";

type Props<Row> = {
	type: NoteInfo["type"];
	rows: readonly Row[];
	columns: readonly Column<Row>[];
	rowKey: (row: Row) => string | number;
	searchText: (row: Row) => string;
	initialSort: SortState;
	isSubject?: (row: Row) => boolean;
};

const ClearButton = ({ type }: { type: NoteInfo["type"] }) => {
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
		<Button disabled={busy} onClick={() => void clear()}>
			{fill(copy.notes.clear, { type: name })}
		</Button>
	);
};

export const NotesPanel = <Row,>({
	type,
	rows,
	columns,
	rowKey,
	searchText,
	initialSort,
	isSubject,
}: Props<Row>) => {
	const list = useNotesList({ rows, columns, searchText, initialSort });
	return (
		<Panel
			title={copy.notes.panelTitles[type]}
			meta={fill(copy.notes.count, { count: list.total })}
			actions={rows.length > 0 ? <ClearButton type={type} /> : undefined}
			flush
		>
			{list.searchable ? (
				<FilterBar
					search={
						<SearchField
							value={list.search}
							onChange={list.setSearch}
							label={copy.notes.search.label}
							placeholder={copy.notes.search.placeholder}
						/>
					}
				/>
			) : null}
			<Table
				columns={[...columns]}
				rows={list.shown}
				rowKey={rowKey}
				sort={list.sort}
				isSubject={isSubject}
				empty={copy.notes.empty[type]}
			/>
			{list.pager}
		</Panel>
	);
};
