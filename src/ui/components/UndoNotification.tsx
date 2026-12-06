import type { ReactNode } from "react";
import { UndoToast } from "@fne/ui";
import { toWorker } from "../util/toWorker.ts";
import { showNotification } from "../util/showNotification.ts";
import { copy } from "../copy.ts";

type Props = {
	actionName?: string;
	undoKey: number;
	title: ReactNode;
};

export const showUndoNotification = ({
	actionName = copy.undoNotification.defaultAction,
	undoKey,
	title,
}: Props) => {
	showNotification({
		type: "undo",
		text: (
			<UndoToast
				action={actionName}
				onUndo={async () => await toWorker("undoLog", "undo", undoKey)}
			>
				{title}
			</UndoToast>
		),
		onClose: async () => {
			await toWorker("undoLog", "remove", undoKey);
		},
	});
};
