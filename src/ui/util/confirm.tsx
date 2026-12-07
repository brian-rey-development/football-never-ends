import { useCallback, useState } from "react";
import { confirmable, createConfirmation } from "react-confirm";
import { Button, Dialog, Stack, TextInput } from "@fne/ui";
import { focusOnMount } from "./refCallbacks.ts";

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
					<Button onClick={cancel}>{cancelText}</Button>
					<Button
						variant="primary"
						onClick={ok}
						ref={defaultValue === undefined ? focusOnMount : undefined}
					>
						{okText}
					</Button>
				</>
			}
		>
			<Stack>
				{confirmation}
				{defaultValue !== undefined ? (
					<form
						onSubmit={(event) => {
							event.preventDefault();
							ok();
						}}
					>
						<TextInput
							label={confirmation}
							onFocus={(event) => event.currentTarget.select()}
							value={controlledValue}
							onChange={(event) => {
								setControlledValue(event.target.value);
							}}
						/>
					</form>
				) : null}
			</Stack>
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
