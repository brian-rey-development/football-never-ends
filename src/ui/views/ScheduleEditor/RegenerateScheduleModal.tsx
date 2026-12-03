import { useState } from "react";
import { ActionButton } from "../../components/ActionButton.tsx";
import { showNotification } from "../../util/showNotification.ts";
import type { View } from "@fne/contract";
import { toWorker } from "../../util/toWorker.ts";
import { focusOnMount } from "../../util/refCallbacks.ts";
import { Dialog } from "@fne/ui";
import { copy } from "../../copy.ts";

export const RegenerateScheduleModal = ({
	onCancel,
	onRegenerated,
	show,
}: {
	onCancel: () => void;
	onRegenerated: (schedule: View<"scheduleEditor">["schedule"]) => void;
	show: boolean;
}) => {
	const [regeneratingSchedule, setRegeneratingSchedule] = useState(false);

	const onSubmit = async () => {
		setRegeneratingSchedule(true);

		try {
			const schedule = await toWorker("main", "regenerateSchedule", undefined);
			onRegenerated(schedule);
		} catch (error) {
			showNotification({
				type: "error",
				text: error.message,
			});
		} finally {
			setRegeneratingSchedule(false);
		}
	};

	return (
		<Dialog
			open={show}
			onClose={onCancel}
			size="sm"
			label={copy.dialogLabels.regenerateSchedule}
			footer={
				<>
					<button
						className="btn btn-secondary"
						disabled={regeneratingSchedule}
						onClick={onCancel}
					>
						{copy.buttons.cancel}
					</button>
					<ActionButton
						onClick={onSubmit}
						processing={regeneratingSchedule}
						processingText="Generating"
						ref={focusOnMount}
						variant="primary"
					>
						{copy.regenerateSchedule.confirm}
					</ActionButton>
				</>
			}
		>
			{copy.regenerateSchedule.prompt}
		</Dialog>
	);
};
