import { useState } from "react";
import { deleteScheduledEvent, previewDelete } from "./actions.ts";
import type { Editing } from "./ScheduledEventEditor.tsx";

type PendingDelete = { id: number; changes: string[] };

export const useScheduledEventsState = () => {
	const [editing, setEditing] = useState<Editing | undefined>();

	// When deleting an event would change or delete other events, the user needs to confirm
	const [pendingDelete, setPendingDelete] = useState<
		PendingDelete | undefined
	>();

	const requestDelete = async (id: number) => {
		const changes = await previewDelete(id);

		if (changes.length > 0) {
			setPendingDelete({ id, changes });
			return;
		}

		await deleteScheduledEvent(id);
	};

	return {
		editing,
		setEditing,
		pendingDelete,
		setPendingDelete,
		requestDelete,
	};
};
