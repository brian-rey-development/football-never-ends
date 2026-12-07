import clsx from "clsx";
import {
	type ButtonHTMLAttributes,
	type MouseEvent,
	type ReactNode,
	type Ref,
} from "react";
import {
	type Availability,
	Button,
	type ButtonVariant,
	type Reason,
} from "@fne/ui";

const ProcessingSpinner = ({ text = "Processing" }: { text?: string }) => {
	return (
		<>
			<span className="app-spinner" role="status" aria-hidden="true"></span>{" "}
			{text}
		</>
	);
};

type ActionAvailability =
	| { disabled?: false; reason?: undefined }
	| { disabled: boolean; reason: Reason };

const availabilityOf = (props: ActionAvailability): Availability =>
	props.disabled ? { disabled: true, reason: props.reason } : {};

export const ActionButton = ({
	children,
	form,
	maintainWidth = true,
	onClick,
	processing,
	processingText,
	ref,
	type,
	variant = "primary",
	...availability
}: {
	children: ReactNode;
	maintainWidth?: boolean;
	onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
	processing: boolean;
	processingText?: string;
	ref?: Ref<HTMLButtonElement>;
	variant?: ButtonVariant;
} & ActionAvailability &
	Pick<ButtonHTMLAttributes<HTMLButtonElement>, "form" | "type">) => {
	// maintainWidth stacks both states in one grid cell, so the button keeps the width of the wider one (https://x.com/wesbos/status/1834242925401694490)
	return (
		<Button
			form={form}
			type={type ?? "submit"}
			variant={variant}
			className={maintainWidth ? "app-action-grid" : undefined}
			busy={processing}
			{...availabilityOf(availability)}
			onClick={onClick}
			ref={ref}
		>
			{maintainWidth ? (
				<>
					<span
						className={clsx("app-action-layer", processing && "app-hidden")}
					>
						{children}
					</span>
					<span
						className={clsx("app-action-layer", !processing && "app-hidden")}
					>
						<ProcessingSpinner text={processingText} />
					</span>
				</>
			) : processing ? (
				<ProcessingSpinner text={processingText} />
			) : (
				children
			)}
		</Button>
	);
};
