import { useState } from "react";
import { helpers } from "../../util/helpers.ts";
import { toWorker } from "../../util/toWorker.ts";
import clsx from "clsx";
import type { NoteInfo } from "../../../common/noteInfo.ts";
import { copy, fill } from "../../copy.ts";

const MAX_WIDTH = 600;
const Note = (
	props:
		| {
				initialNote: string | undefined;
				note?: undefined;
				info: NoteInfo;
				infoLink?: boolean;
				xs?: boolean;
		  }
		| {
				initialNote?: undefined;
				note: string | undefined;
				info: NoteInfo;
				infoLink?: boolean;
				xs?: boolean;
		  },
) => {
	const { initialNote, note, info, infoLink, xs } = props;

	const [editing, setEditing] = useState(false);
	const [editedNote, setEditedNote] = useState(initialNote ?? note ?? "");

	if (editing) {
		return (
			<form
				onSubmit={async (event) => {
					event.preventDefault();
					await toWorker("main", "setNote", {
						...info,
						editedNote,
					});
					setEditing(false);
				}}
			>
				<textarea
					className="form-control"
					rows={5}
					onChange={(event) => {
						setEditedNote(event.target.value);
					}}
					style={{ maxWidth: MAX_WIDTH }}
					value={editedNote}
				/>

				<div className="mt-2 d-flex gap-2" style={{ maxWidth: MAX_WIDTH }}>
					<button type="submit" className="btn btn-primary btn-sm">
						{copy.buttons.save}
					</button>
					<button
						type="reset"
						className="btn btn-secondary btn-sm"
						onClick={() => {
							setEditing(false);
						}}
					>
						{copy.buttons.cancel}
					</button>
					{infoLink ? (
						<div className="ms-auto">
							<a href={helpers.leagueUrl(["notes", info.type])}>
								{copy.notes.viewAll}
							</a>
						</div>
					) : null}
				</div>
			</form>
		);
	}

	const name = copy.notes.typeNames[info.type];

	const noteToShow = Object.hasOwn(props, "initialNote") ? editedNote : note;

	if (noteToShow === undefined || noteToShow === "") {
		return (
			<button
				type="button"
				className={clsx("btn btn-secondary", xs ? "btn-xs" : "btn-sm")}
				onClick={() => {
					setEditing(true);
				}}
			>
				{fill(copy.notes.addNote, { type: name })}
			</button>
		);
	}

	return (
		<>
			<div
				className={"overflow-auto small-scrollbar"}
				style={{ whiteSpace: "pre-line", maxHeight: 300, maxWidth: MAX_WIDTH }}
			>
				{noteToShow}
			</div>
			<button
				type="button"
				className="btn btn-secondary btn-sm mt-2"
				onClick={() => {
					setEditing(true);
				}}
			>
				{fill(copy.notes.editNote, { type: name })}
			</button>
		</>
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
