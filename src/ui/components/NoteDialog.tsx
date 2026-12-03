import { copy } from "../copy.ts";
import { useState, type FormEvent } from "react";
import type { NoteInfo } from "../../common/noteInfo.ts";
import { toWorker } from "../util/toWorker.ts";
import { Button, Cluster, Dialog, Stack, Text } from "@fne/ui";

const NOTE_ROWS = 6;

const NoteForm = ({
	info,
	note,
	title,
	onDone,
}: {
	info: NoteInfo;
	note: string | undefined;
	title: string;
	onDone: () => void;
}) => {
	const [text, setText] = useState(note ?? "");
	const save = async (event: FormEvent) => {
		event.preventDefault();
		await toWorker("main", "setNote", { ...info, editedNote: text.trim() });
		onDone();
	};
	return (
		<form onSubmit={save}>
			<Stack>
				<h2 className="ds-dialog-title">{title}</h2>
				<textarea
					className="ds-textarea"
					aria-label={title}
					rows={NOTE_ROWS}
					value={text}
					onChange={(event) => setText(event.target.value)}
				/>
				<Cluster>
					<Button type="submit" variant="primary">
						{copy.scouting.note.save}
					</Button>
					<Button onClick={onDone}>{copy.scouting.note.cancel}</Button>
				</Cluster>
			</Stack>
		</form>
	);
};

type NoteProps = {
	info: NoteInfo;
	note: string | undefined;
	title: string;
};

export const noteLabel = (note: string | undefined) =>
	note ? copy.scouting.note.edit : copy.scouting.note.add;

// A private note on a player or a team's season. Every note also shows up in the GM office. Saving an empty note deletes it
export const NoteDialog = ({
	open,
	onClose,
	...props
}: NoteProps & { open: boolean; onClose: () => void }) => (
	<Dialog open={open} onClose={onClose} label={props.title}>
		<NoteForm {...props} onDone={onClose} />
	</Dialog>
);

export const NoteButton = (props: NoteProps) => {
	const [open, setOpen] = useState(false);
	return (
		<>
			<Button variant="quiet" onClick={() => setOpen(true)}>
				{noteLabel(props.note)}
			</Button>
			<NoteDialog {...props} open={open} onClose={() => setOpen(false)} />
		</>
	);
};

// The note as one muted line, the full text on hover
export const NoteLine = ({ note }: { note: string | undefined }) =>
	note ? (
		<Text tone="muted" className="ds-clamp-1" title={note}>
			{note}
		</Text>
	) : null;
