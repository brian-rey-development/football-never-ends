import { copy, fill } from "../../copy.ts";
import { showUndoNotification } from "../../components/UndoNotification.tsx";

export const showReleaseUndo = ({
	name,
	undoKey,
}: {
	name: string;
	undoKey: number;
}) => {
	showUndoNotification({
		actionName: "release",
		undoKey,
		title: fill(copy.negotiationList.released, { name }),
	});
};
