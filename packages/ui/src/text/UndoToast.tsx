import { upperCaseFirstLetter } from "@fne/kernel";
import { useState, type ReactNode } from "react";
import { fill, uiStrings } from "../host.ts";
import { Button } from "../controls/Controls.tsx";
import { Toast } from "./Toast.tsx";

type Status = "ready" | "undoing" | "undone" | "failed";

// An immediate action, such as adding a prospect to the board, runs at once and offers its own reversal here instead of asking first. action names it in lower case, such as "add to board", and onUndo reports whether the reversal worked
export const UndoToast = ({
	action,
	onUndo,
	children,
}: {
	action: string;
	onUndo: () => Promise<boolean>;
	children: ReactNode;
}) => {
	const [status, setStatus] = useState<Status>("ready");
	const undo = async () => {
		setStatus("undoing");
		const worked = await onUndo().catch(() => false);
		setStatus(worked ? "undone" : "failed");
	};
	const UNDO = uiStrings().undo;
	if (status === "undone") {
		return (
			<Toast>
				{fill(UNDO.undone, { action: upperCaseFirstLetter(action) })}
			</Toast>
		);
	}
	if (status === "failed") {
		return <Toast>{fill(UNDO.failed, { action })}</Toast>;
	}
	return (
		<Toast
			action={
				<Button busy={status === "undoing"} onClick={undo}>
					{UNDO.undo}
				</Button>
			}
		>
			{children}
		</Toast>
	);
};
