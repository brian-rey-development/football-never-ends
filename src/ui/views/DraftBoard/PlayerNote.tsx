import { useState } from "react";
import type { BoardProspect } from "../../../common/draftBoard.ts";
import {
	NoteDialog,
	NoteLine,
	noteLabel,
} from "../../components/NoteDialog.tsx";
import { TextButton } from "@fne/ui";
import { copy, fill } from "../../copy.ts";

// The player's one note, with its link to write or edit it right beside the text
export const PlayerNote = ({ p }: { p: BoardProspect }) => {
	const [open, setOpen] = useState(false);
	return (
		<span className={p.note ? "db-note" : "db-note db-note-empty"}>
			<NoteLine note={p.note} />
			<TextButton onClick={() => setOpen(true)}>{noteLabel(p.note)}</TextButton>
			<NoteDialog
				open={open}
				onClose={() => setOpen(false)}
				info={{ type: "player", pid: p.pid }}
				note={p.note}
				title={fill(copy.draftBoard.note.title, { name: p.name })}
			/>
		</span>
	);
};
