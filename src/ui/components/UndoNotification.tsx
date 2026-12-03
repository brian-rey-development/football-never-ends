import { useState, type ReactNode } from "react";
import { toWorker } from "../util/toWorker.ts";
import { helpers } from "../util/helpers.ts";
import { showNotification } from "../util/showNotification.ts";
import { Button, Toast } from "@fne/ui";
import { copy, fill } from "../copy.ts";

type Props = {
	actionName?: string;
	undoKey: number;
	title: ReactNode;
};

const UndoNotification = ({
	actionName = copy.undoNotification.defaultAction,
	undoKey,
	title,
}: Props) => {
	const [status, setStatus] = useState<"init" | "waiting" | "success" | "fail">(
		"init",
	);

	const undo = async () => {
		setStatus("waiting");
		let result;
		try {
			result = await toWorker("undoLog", "undo", undoKey);
		} finally {
			setStatus(result ? "success" : "fail");
		}
	};

	if (status === "success") {
		return fill(copy.undoNotification.undone, {
			action: helpers.upperCaseFirstLetter(actionName),
		});
	} else if (status === "fail") {
		return fill(copy.undoNotification.failed, { action: actionName });
	} else {
		return (
			<Toast
				action={
					<Button disabled={status === "waiting"} onClick={undo}>
						{copy.undoNotification.undo}
					</Button>
				}
			>
				{title}
			</Toast>
		);
	}
};

export const showUndoNotification = (props: Props) => {
	showNotification({
		type: "undo",
		text: <UndoNotification {...props} />,
		onClose: async () => {
			await toWorker("undoLog", "remove", props.undoKey);
		},
	});
};
