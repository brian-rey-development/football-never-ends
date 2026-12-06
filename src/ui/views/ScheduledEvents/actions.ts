import { copy } from "../../copy.ts";
import { showUndoNotification } from "../../components/UndoNotification.tsx";
import { toWorker } from "../../util/toWorker.ts";

const showDeleteUndo = (undoKey: number, title: string) => {
	showUndoNotification({ actionName: "delete", undoKey, title });
};

export const bulkDelete = async (type: string) => {
	const undoKey = await toWorker("main", "deleteScheduledEvents", type);

	if (undoKey !== undefined) {
		showDeleteUndo(undoKey, copy.scheduledEvents.deletedMany);
	}
};

export const deleteScheduledEvent = async (id: number) => {
	const { undoKey } = await toWorker("main", "deleteScheduledEvent", {
		dryRun: false,
		id,
	});

	if (undoKey !== undefined) {
		showDeleteUndo(undoKey, copy.scheduledEvents.deletedOne);
	}
};

export const previewDelete = async (id: number) => {
	const { changes } = await toWorker("main", "deleteScheduledEvent", {
		dryRun: true,
		id,
	});
	return changes;
};
