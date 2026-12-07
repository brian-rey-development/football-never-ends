import { UndoToast } from "@fne/ui";
import { showNotification } from "../../util/showNotification.ts";

// Adding or removing a board prospect happens at once and offers its reversal in a toast, because a confirmation on every board change would train the user to click through them
export const offerUndo = ({
	text,
	action,
	undo,
}: {
	text: string;
	action: string;
	undo: () => Promise<boolean>;
}) =>
	showNotification({
		type: "undo",
		text: (
			<UndoToast action={action} onUndo={undo}>
				{text}
			</UndoToast>
		),
	});
