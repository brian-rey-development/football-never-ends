import { showUndoNotification } from "./UndoNotification.tsx";

export const showSignUndo = ({
	name,
	undoKey,
}: {
	name: string;
	undoKey: number;
}) => {
	showUndoNotification({
		actionName: "signing",
		undoKey,
		title: `Signed ${name}`,
	});
};
