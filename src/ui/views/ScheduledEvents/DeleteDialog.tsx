import { Button, Dialog } from "@fne/ui";
import { copy } from "../../copy.ts";
import { useAction } from "../../util/useAction.ts";
import { deleteScheduledEvent } from "./actions.ts";

export const DeleteDialog = ({
	pending,
	onClose,
}: {
	pending: { id: number; changes: string[] } | undefined;
	onClose: () => void;
}) => {
	const { busy, run } = useAction();

	const confirm = async () => {
		if (pending) {
			await run(async () => {
				await deleteScheduledEvent(pending.id);
				onClose();
			});
		}
	};

	return (
		<Dialog
			open={!!pending}
			onClose={onClose}
			size="sm"
			title={copy.dialogLabels.deleteScheduledEvent}
			footer={
				<>
					<Button disabled={busy} onClick={onClose}>
						{copy.buttons.cancel}
					</Button>
					<Button variant="danger" disabled={busy} onClick={confirm}>
						{copy.buttons.delete}
					</Button>
				</>
			}
		>
			<p>{copy.scheduledEvents.deletingChanges}</p>
			<ul>
				{pending?.changes.map((change, i) => (
					<li key={i}>{change}</li>
				))}
			</ul>
		</Dialog>
	);
};
