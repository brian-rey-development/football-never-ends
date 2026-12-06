import clsx from "clsx";
import type { FormEventHandler, ReactNode } from "react";
import { ButtonLink, TextButton, TextLink } from "../controls/Controls.tsx";
import { Icon } from "../text/Icon.tsx";
import { Text } from "../text/Text.tsx";

// The header of a sheet that opens with a logo or a portrait beside the page title
export const SheetTop = ({
	media,
	children,
}: {
	media: ReactNode;
	children: ReactNode;
}) => (
	<div className="ds-sheet-top">
		{media}
		{children}
	</div>
);

// Rows that ask the user to act, each with its icon, a title with its detail and a link to the screen that settles it. Urgent rows swap the icon for an alert and lead with a button
export const ActionRows = ({ children }: { children: ReactNode }) => (
	<ul className="ds-action-rows">{children}</ul>
);

type ActionRowProps = {
	urgent: boolean;
	icon: ReactNode;
	title: string;
	detail: string;
	action: ReactNode;
};

export const ActionRow = ({
	urgent,
	icon,
	title,
	detail,
	action,
}: ActionRowProps) => (
	<li className={clsx("ds-action-row", urgent && "ds-action-row-urgent")}>
		<span className="ds-action-row-icon">{icon}</span>
		<span className="ds-action-row-text">
			<strong>{title}</strong>
			<Text tone="sub">{detail}</Text>
		</span>
		{action}
	</li>
);

export const ActionLink = ({
	href,
	urgent,
	children,
}: {
	href: string;
	urgent: boolean;
	children: ReactNode;
}) =>
	urgent ? (
		<ButtonLink variant="primary" className="ds-action-go" href={href}>
			{children}
			<Icon name="chevronRight" />
		</ButtonLink>
	) : (
		<TextLink className="ds-action-go" href={href}>
			{children}
			<Icon name="chevronRight" />
		</TextLink>
	);

// A to-do list. Each item is a checkbox with its text, an optional note such as when it was done, and a way to delete it
export const TaskList = ({ children }: { children: ReactNode }) => (
	<ul className="ds-task-list">{children}</ul>
);

export const TaskItem = ({ children }: { children: ReactNode }) => (
	<li className="ds-task-item">{children}</li>
);

type TaskCheckProps = {
	checked: boolean;
	disabled: boolean;
	onChange: (checked: boolean) => void;
	children: ReactNode;
};

export const TaskCheck = ({
	checked,
	disabled,
	onChange,
	children,
}: TaskCheckProps) => (
	<label className="ds-check">
		<input
			type="checkbox"
			checked={checked}
			disabled={disabled}
			onChange={(event) => onChange(event.target.checked)}
		/>
		<span className={clsx(checked && "ds-task-done")}>{children}</span>
	</label>
);

export const TaskRemove = ({
	label,
	disabled,
	onClick,
}: {
	label: string;
	disabled: boolean;
	onClick: () => void;
}) => (
	<TextButton
		className="ds-task-remove"
		aria-label={label}
		disabled={disabled}
		onClick={onClick}
	>
		<Icon name="close" />
	</TextButton>
);

// The row that adds an item, with its field and the button that appears once there is text to add
export const TaskAdd = ({
	onSubmit,
	children,
}: {
	onSubmit: FormEventHandler<HTMLFormElement>;
	children: ReactNode;
}) => (
	<form className="ds-task-add" onSubmit={onSubmit}>
		<Icon name="plus" />
		{children}
	</form>
);

// Short rows without bullets, each with its first part taking the room and a figure or mark at the end
export const LineList = ({ children }: { children: ReactNode }) => (
	<ul className="ds-line-list">{children}</ul>
);

export const LineRow = ({ children }: { children: ReactNode }) => (
	<li className="ds-line-row">{children}</li>
);

// A paragraph cut to two lines, so a long note never stretches the list it sits in
export const ClampText = ({ children }: { children: ReactNode }) => (
	<p className="ds-clamp-text">{children}</p>
);
