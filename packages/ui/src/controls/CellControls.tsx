import type { ReactNode } from "react";
import { Icon, type IconName } from "../text/Icon.tsx";

type CellCheckboxProps = {
	label: string;
	checked: boolean;
	disabled?: boolean;
	onChange: (checked: boolean) => void;
};

// A checkbox in a table cell, whose column head is the only visible name, so its own name is for screen readers
export const CellCheckbox = ({
	label,
	checked,
	disabled,
	onChange,
}: CellCheckboxProps) => (
	<label className="ds-check">
		<input
			type="checkbox"
			aria-label={label}
			checked={checked}
			disabled={disabled}
			onChange={(e) => onChange(e.target.checked)}
		/>
	</label>
);

// A name that opens something, inked like the names around it and showing it is clickable on hover
export const OpenName = ({
	onClick,
	children,
}: {
	onClick: () => void;
	children: ReactNode;
}) => (
	<button type="button" className="ds-open-name" onClick={onClick}>
		{children}
	</button>
);

type IconButtonProps = {
	icon: IconName;
	label: string;
	pressed?: boolean;
	onClick: () => void;
};

// An icon alone as a button, such as removing a row. The label names it for screen readers and the tooltip, and pressed marks a toggle
export const IconButton = ({
	icon,
	label,
	pressed,
	onClick,
}: IconButtonProps) => (
	<button
		type="button"
		className="ds-icon-button"
		aria-pressed={pressed}
		title={label}
		onClick={onClick}
	>
		<Icon name={icon} label={label} />
	</button>
);
