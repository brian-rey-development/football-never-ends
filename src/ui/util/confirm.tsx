import { useCallback, useState } from "react";
import { confirmable, createConfirmation } from "react-confirm";
import { Dialog } from "@fne/ui";
import { focusOnMount, selectOnMount } from "./refCallbacks.ts";

const Confirm = confirmable<
	{
		confirmation: string;
		defaultValue?: string;
		okText?: string;
		cancelText?: string;
	},
	boolean | string | null
>(({ show, proceed, confirmation, defaultValue, okText, cancelText }) => {
	okText = okText ?? "OK";
	cancelText = cancelText ?? "Cancel";
	const [controlledValue, setControlledValue] = useState(defaultValue ?? "");
	const ok = useCallback(
		() => proceed(defaultValue === undefined ? true : controlledValue),
		[controlledValue, defaultValue, proceed],
	);
	const cancel = useCallback(
		() => proceed(defaultValue === undefined ? false : null),
		[defaultValue, proceed],
	);

	return (
		<Dialog
			open={show}
			onClose={cancel}
			size="sm"
			label={confirmation}
			footer={
				<>
					<button className="btn btn-secondary" onClick={cancel}>
						{cancelText}
					</button>
					<button
						className="btn btn-primary"
						onClick={ok}
						ref={defaultValue === undefined ? focusOnMount : undefined}
					>
						{okText}
					</button>
				</>
			}
		>
			{confirmation}
			{defaultValue !== undefined ? (
				<form
					className="mt-3"
					onSubmit={(event) => {
						event.preventDefault();
						ok();
					}}
				>
					<input
						ref={selectOnMount}
						type="text"
						className="form-control"
						value={controlledValue}
						onChange={(event) => {
							setControlledValue(event.target.value);
						}}
					/>
				</form>
			) : null}
		</Dialog>
	);
});

const confirmFunction = createConfirmation(Confirm);

export function confirm(
	message: string,
	options: {
		defaultValue: string;
		okText?: string;
		cancelText?: string;
	},
): Promise<string | null>;

export function confirm(
	message: string,
	options?: {
		defaultValue?: undefined;
		okText?: string;
		cancelText?: string;
	},
): Promise<boolean>;

export function confirm(
	message: string,
	{
		defaultValue,
		okText,
		cancelText,
	}: {
		defaultValue?: string;
		okText?: string;
		cancelText?: string;
	} = {},
) {
	return confirmFunction({
		confirmation: message,
		defaultValue,
		okText,
		cancelText,
	});
}
