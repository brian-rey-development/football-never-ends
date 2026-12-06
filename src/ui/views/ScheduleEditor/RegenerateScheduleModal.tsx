import { useState } from "react";
import { showNotification } from "../../util/showNotification.ts";
import type { View } from "@fne/contract";
import { toWorker } from "../../util/toWorker.ts";
import { focusOnMount } from "../../util/refCallbacks.ts";
import { Button, Dialog } from "@fne/ui";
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
					<Button disabled={regeneratingSchedule} onClick={onCancel}>
						{copy.buttons.cancel}
					</Button>
					<Button
						variant="primary"
						disabled={regeneratingSchedule}
						onClick={onSubmit}
						ref={focusOnMount}
					>
						{regeneratingSchedule
							? copy.regenerateSchedule.generating
							: copy.regenerateSchedule.confirm}
					</Button>
				</>
			}
		>
			{copy.regenerateSchedule.prompt}
		</Dialog>
	);
};
