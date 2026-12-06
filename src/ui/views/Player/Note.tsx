import { useState } from "react";
import { Button, Cluster, Stack, TextArea } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { toWorker } from "../../util/toWorker.ts";
import type { NoteInfo } from "../../../common/noteInfo.ts";
import { copy, fill } from "../../copy.ts";

const MAX_WIDTH = 600;
const MAX_HEIGHT = 300;
const EDIT_ROWS = 5;

type NoteProps =
	| {
			initialNote: string | undefined;
			note?: undefined;
			info: NoteInfo;
			infoLink?: boolean;
	  }
	| {
			initialNote?: undefined;
			note: string | undefined;
			info: NoteInfo;
			infoLink?: boolean;
	  };

type EditorProps = {
	info: NoteInfo;
	infoLink: boolean | undefined;
	text: string;
	setText: (text: string) => void;
	save: () => Promise<void>;
	close: () => void;
};

const Editor = ({
	info,
	infoLink,
	text,
	setText,
	save,
	close,
}: EditorProps) => (
	<form
		style={{ maxWidth: MAX_WIDTH }}
		onSubmit={async (event) => {
			event.preventDefault();
			await save();
		}}
	>
		<Stack gap="sm">
			<TextArea
				label={fill(copy.notes.editNote, {
					type: copy.notes.typeNames[info.type],
				})}
				rows={EDIT_ROWS}
				value={text}
				onChange={setText}
			/>
			<Cluster spread>
				<Cluster>
					<Button type="submit" variant="primary">
						{copy.buttons.save}
					</Button>
					<Button onClick={close}>{copy.buttons.cancel}</Button>
				</Cluster>
				{infoLink ? (
					<a href={helpers.leagueUrl(["notes", info.type])}>
						{copy.notes.viewAll}
					</a>
				) : null}
			</Cluster>
		</Stack>
	</form>
);

const Note = (props: NoteProps) => {
	const { initialNote, note, info, infoLink } = props;
	const [editing, setEditing] = useState(false);
	const [editedNote, setEditedNote] = useState(initialNote ?? note ?? "");
	const save = async () => {
		await toWorker("main", "setNote", { ...info, editedNote });
		setEditing(false);
	};
	if (editing) {
		return (
			<Editor
				info={info}
				infoLink={infoLink}
				text={editedNote}
				setText={setEditedNote}
				save={save}
				close={() => setEditing(false)}
			/>
		);
	}
	const name = copy.notes.typeNames[info.type];
	const noteToShow = Object.hasOwn(props, "initialNote") ? editedNote : note;
	if (noteToShow === undefined || noteToShow === "") {
		return (
			<Button onClick={() => setEditing(true)}>
				{fill(copy.notes.addNote, { type: name })}
			</Button>
		);
	}
	return (
		<Stack gap="sm">
			<div
				style={{
					whiteSpace: "pre-line",
					overflow: "auto",
					maxHeight: MAX_HEIGHT,
					maxWidth: MAX_WIDTH,
				}}
			>
				{noteToShow}
			</div>
			<div>
				<Button onClick={() => setEditing(true)}>
					{fill(copy.notes.editNote, { type: name })}
				</Button>
			</div>
		</Stack>
	);
};

// Only for the controlled version of Note, since otherwise the sort/search values could be stale
export const wrappedNote = (
	props: Extract<Parameters<typeof Note>[0], { note: string | undefined }>,
) => {
	return {
		value: <Note {...props} />,
		searchValue: props.note,
		sortValue: props.note,
	};
};

export default Note;
