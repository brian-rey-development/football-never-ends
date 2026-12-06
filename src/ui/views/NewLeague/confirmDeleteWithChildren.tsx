import { useState } from "react";
import { confirmable, createConfirmation } from "react-confirm";
import { Button, Dialog, Select, Stack } from "@fne/ui";
import { copy } from "../../copy.ts";

const DELETE = "delete";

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
	const [choice, setChoice] = useState(
		deleteChildrenText !== undefined ? DELETE : String(siblings[0]?.key),
	);
	const ok = () => {
		proceed({
			proceed: true,
			key: choice === DELETE ? undefined : Number.parseInt(choice),
		});
	};
	const cancel = () => {
		proceed({
			proceed: false,
		});
	};

	return (
		<Dialog
			open={show}
			onClose={cancel}
			size="sm"
			label={copy.dialogLabels.delete}
			footer={
				<>
					<Button onClick={cancel}>{copy.buttons.cancel}</Button>
					<Button variant="primary" onClick={ok}>
						{deleteButtonText}
					</Button>
				</>
			}
		>
			<form
				onSubmit={(event) => {
					event.preventDefault();
					ok();
				}}
			>
				<Stack gap="md">
					{text}
					<Select
						aria-label={copy.dialogLabels.delete}
						value={choice}
						onChange={(event) => setChoice(event.target.value)}
					>
						{deleteChildrenText !== undefined ? (
							<option value={DELETE}>{deleteChildrenText}</option>
						) : null}
						{siblings.map(({ key, text }) => (
							<option key={key} value={key}>
								{text}
							</option>
						))}
					</Select>
				</Stack>
			</form>
		</Dialog>
	);
});

const confirmFunction = createConfirmation(Confirm);

const confirmDeleteWithChildren = (args: Args) => {
	return confirmFunction(args);
};

export default confirmDeleteWithChildren;
