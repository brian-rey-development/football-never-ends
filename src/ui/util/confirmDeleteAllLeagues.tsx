import { useState } from "react";
import { confirmable, createConfirmation } from "react-confirm";
import { focusOnMount } from "./refCallbacks.ts";
import { Dialog } from "@fne/ui";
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
						<button
							className="btn btn-secondary"
							onClick={cancel}
							ref={focusOnMount}
						>
							{copy.buttons.cancel}
						</button>
						<button className="btn btn-danger" onClick={ok}>
							{copy.confirmDeleteAllLeagues.delete}
						</button>
					</>
				}
			>
				{copy.confirmDeleteAllLeagues.prompt}
				<form
					className="mt-3"
					onSubmit={(event) => {
						event.preventDefault();
						ok();
					}}
				>
					<div className="form-check">
						<input
							className="form-check-input"
							type="checkbox"
							checked={unstarredOnly}
							id="deleteAllLeaguesType"
							onChange={() => {
								setUnstarredOnly((checked) => !checked);
							}}
						/>
						<label className="form-check-label" htmlFor="deleteAllLeaguesType">
							{copy.confirmDeleteAllLeagues.unstarredOnly}
						</label>
					</div>
				</form>
			</Dialog>
		);
	},
);

const confirmFunction = createConfirmation(Confirm);

export const confirmDeleteAllLeagues = () => {
	return confirmFunction({});
};
