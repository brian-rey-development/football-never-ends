import { Button, Stack, Text, VisuallyHidden, type Column } from "@fne/ui";
import type { NoteInfo } from "../../../common/noteInfo.ts";
import { NoteButton } from "../../components/NoteDialog.tsx";
import { copy, fill } from "../../copy.ts";
import { toWorker } from "../../util/toWorker.ts";

const typeName = (info: NoteInfo) => copy.notes.typeNames[info.type];

const NoteCell = ({
	note,
	info,
}: {
	note: string | undefined;
	info: NoteInfo;
}) => (
	<Stack gap="xs">
		<Text tone={undefined} as="p" style={{ whiteSpace: "pre-line" }}>
			{note}
		</Text>
		<div>
			<NoteButton
				info={info}
				note={note}
				title={fill(copy.notes.editNote, { type: typeName(info) })}
			/>
		</div>
	</Stack>
);

const deleteNote = (info: NoteInfo) =>
	toWorker("main", "setNote", { ...info, editedNote: "" });

export const noteColumn = <Row,>(
	noteOf: (row: Row) => string | undefined,
	infoOf: (row: Row) => NoteInfo,
): Column<Row> => ({
	key: "note",
	label: copy.notes.columns.note,
	align: "left",
	fill: true,
	wrap: true,
	cell: (row) => <NoteCell note={noteOf(row)} info={infoOf(row)} />,
	sortValue: noteOf,
});

export const deleteColumn = <Row,>(
	infoOf: (row: Row) => NoteInfo,
): Column<Row> => ({
	key: "delete",
	label: <VisuallyHidden>{copy.players.shared.actions}</VisuallyHidden>,
	cell: (row) => (
		<Button variant="quiet" onClick={() => void deleteNote(infoOf(row))}>
			{copy.buttons.delete}
		</Button>
	),
});
