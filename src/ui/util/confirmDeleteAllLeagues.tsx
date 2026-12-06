import { useState } from "react";
import { confirmable, createConfirmation } from "react-confirm";
import { focusOnMount } from "./refCallbacks.ts";
import { Button, Checkbox, Dialog, Stack } from "@fne/ui";
import { copy } from "../copy.ts";

const Confirm = confirmable<unknown, "all" | "unstarred" | null>(
	({ show, proceed }) => {
		const [unstarredOnly, setUnstarredOnly] = useState(true);

		const cancel = () => proceed(null);
		const ok = () => proceed(unstarredOnly ? "unstarred" : "all");

		return (
			<Dialog
				open={show}
				onClose={cancel}
				size="sm"
				label={copy.dialogLabels.deleteAllLeagues}
				footer={
					<>
						<Button onClick={cancel} ref={focusOnMount}>
							{copy.buttons.cancel}
						</Button>
						<Button variant="danger" onClick={ok}>
							{copy.confirmDeleteAllLeagues.delete}
						</Button>
					</>
				}
			>
				<Stack>
					{copy.confirmDeleteAllLeagues.prompt}
					<form
						onSubmit={(event) => {
							event.preventDefault();
							ok();
						}}
					>
						<Checkbox
							label={copy.confirmDeleteAllLeagues.unstarredOnly}
							checked={unstarredOnly}
							onChange={setUnstarredOnly}
						/>
					</form>
				</Stack>
			</Dialog>
		);
	},
);

const confirmFunction = createConfirmation(Confirm);

export const confirmDeleteAllLeagues = () => {
	return confirmFunction({});
};
