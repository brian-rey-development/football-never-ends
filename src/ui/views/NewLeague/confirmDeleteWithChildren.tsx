import { useCallback, useRef } from "react";
import { confirmable, createConfirmation } from "react-confirm";
import { Dialog } from "@fne/ui";
import { copy } from "../../copy.ts";

type Args = {
	text: string;
	deleteButtonText: string;
	deleteChildrenText: string | undefined;
	siblings: {
		key: number;
		text: string;
	}[];
};

const Confirm = confirmable<
	Args,
	{
		proceed: boolean;
		key?: number;
	}
>(({ show, proceed, deleteButtonText, deleteChildrenText, text, siblings }) => {
	const selectRef = useRef<HTMLSelectElement>(null);
	const ok = () => {
		// Use this rather than controlled state to more easily handle the default (don't need to specify the logic to hide "delete" twice)
		const key =
			!selectRef.current || selectRef.current.value === "delete"
				? undefined
				: Number.parseInt(selectRef.current.value);

		proceed({
			proceed: true,
			key,
		});
	};
	const cancel = () => {
		proceed({
			proceed: false,
		});
	};

	const focusSelect = useCallback((element: HTMLSelectElement | null) => {
		selectRef.current = element;
		element?.focus();
	}, []);

	return (
		<Dialog
			open={show}
			onClose={cancel}
			size="sm"
			label={copy.dialogLabels.delete}
			footer={
				<>
					<button className="btn btn-secondary" onClick={cancel}>
						{copy.buttons.cancel}
					</button>
					<button className="btn btn-primary" onClick={ok}>
						{deleteButtonText}
					</button>
				</>
			}
		>
			{text}
			<form
				className="mt-3"
				onSubmit={(event) => {
					event.preventDefault();
					ok();
				}}
			>
				<select ref={focusSelect} className="form-select">
					{deleteChildrenText !== undefined ? (
						<option value="delete">{deleteChildrenText}</option>
					) : null}
					{siblings.map(({ key, text }) => (
						<option key={key} value={key}>
							{text}
						</option>
					))}
				</select>
			</form>
		</Dialog>
	);
});

const confirmFunction = createConfirmation(Confirm);

const confirmDeleteWithChildren = (args: Args) => {
	return confirmFunction(args);
};

export default confirmDeleteWithChildren;
