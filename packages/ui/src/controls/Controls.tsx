import { fill, uiStrings } from "../host.ts";
import { clamp } from "@fne/kernel";
import clsx from "clsx";
import {
	useState,
	type AnchorHTMLAttributes,
	type ButtonHTMLAttributes,
	type InputHTMLAttributes,
	type ReactNode,
	type Ref,
	type SelectHTMLAttributes,
} from "react";
import { Icon, type IconName } from "../text/Icon.tsx";
import {
	BusyButton,
	UnavailableButton,
	type Availability,
} from "./Unavailable.tsx";

export type ButtonVariant = "primary" | "secondary" | "quiet" | "danger";

const VARIANT_CLASS: Record<ButtonVariant, string> = {
	primary: "ds-btn-primary",
	secondary: "ds-btn-secondary",
	quiet: "ds-btn-quiet",
	danger: "ds-btn-danger",
};

type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "disabled"> &
	Availability & {
		variant?: ButtonVariant;
		// Fills the width of its container, for the one request a panel is built around
		block?: boolean;
		ref?: Ref<HTMLButtonElement>;
	};

// Starts an action. The label is a domain verb; one primary button per view at most. A button that cannot run says why, through disabled and its reason, and one that is running says so through busy
export const Button = (props: ButtonProps) => {
	const { variant, block, className, reason, disabled, busy, ...native } =
		props;
	const type = native.type ?? "button";
	const cls = clsx(
		"ds-btn",
		VARIANT_CLASS[variant ?? "secondary"],
		block && "ds-btn-block",
		className,
	);
	if (busy) {
		return <BusyButton {...native} type={type} className={cls} />;
	}
	if (disabled && reason !== undefined) {
		return (
			<UnavailableButton
				{...native}
				type={type}
				className={cls}
				reason={reason}
			/>
		);
	}
	return <button {...native} type={type} className={cls} />;
};

// An action that is only a glyph, such as watching a player in a sheet's bar. The label is the accessible name and the hover text, so the glyph never carries the meaning alone. Like Button, a disabled one says why through its reason, shown in place of the label on hover
type IconButtonProps = Omit<
	ButtonHTMLAttributes<HTMLButtonElement>,
	"children" | "title" | "disabled"
> &
	Availability & {
		icon: IconName;
		label: string;
		variant?: ButtonVariant;
		pressed?: boolean;
	};

type NativeButton = ButtonHTMLAttributes<HTMLButtonElement>;

// Busy and blocked buttons keep their accessible name, and the reason or the wait takes the hover in place of the title
const ReasonedButton = ({
	native,
	title,
	availability,
}: {
	native: NativeButton;
	title?: string;
	availability: Availability;
}) => {
	const typed: NativeButton = { type: "button", ...native };
	if (availability.busy) {
		return <BusyButton {...typed} />;
	}
	return availability.disabled ? (
		<UnavailableButton {...typed} reason={availability.reason} />
	) : (
		<button {...typed} title={title} />
	);
};

const iconNative = ({
	icon,
	label,
	variant = "secondary",
	pressed,
	disabled: _disabled,
	reason: _reason,
	busy: _busy,
	...native
}: IconButtonProps): NativeButton => ({
	...native,
	className: clsx("ds-btn ds-btn-icon", VARIANT_CLASS[variant]),
	"aria-label": label,
	"aria-pressed": pressed,
	children: <Icon name={icon} />,
});

export const IconButton = (props: IconButtonProps) => (
	<ReasonedButton
		availability={props}
		title={props.label}
		native={iconNative(props)}
	/>
);

// Navigation styled as a button, for actions that open another page
export const ButtonLink = ({
	variant = "secondary",
	className,
	children,
	...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: ButtonVariant }) => (
	<a className={clsx("ds-btn", VARIANT_CLASS[variant], className)} {...rest}>
		{children}
	</a>
);

// A quiet link in a panel head, such as "All signings", where an outlined button would shout
export const TextLink = ({
	href,
	className,
	children,
	...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
	<a className={clsx("ds-link", className)} href={href} {...rest}>
		{children}
	</a>
);

// An inline action inside text or a panel head, such as "Show all". A disabled one says why through its reason
export const TextButton = ({
	className,
	...rest
}: Omit<NativeButton, "disabled"> & Availability) => {
	const { disabled: _disabled, reason: _reason, busy: _busy, ...native } = rest;
	return (
		<ReasonedButton
			availability={rest}
			native={{ ...native, className: clsx("ds-link", className) }}
		/>
	);
};

export const Select = ({
	className,
	...rest
}: SelectHTMLAttributes<HTMLSelectElement>) => (
	<select className={clsx("ds-select", className)} {...rest} />
);

// Shows its current choice as plain text and opens the native list when clicked, so a grid of them stays quiet. The label names the choice for screen readers
export const CellSelect = ({
	label,
	shown,
	className,
	...rest
}: Omit<SelectHTMLAttributes<HTMLSelectElement>, "aria-label"> & {
	label: string;
	shown: ReactNode;
}) => (
	<span className={clsx("ds-cell-select", className)}>
		<span aria-hidden="true">{shown}</span>
		<select aria-label={label} {...rest} />
	</span>
);

type SearchFieldProps = {
	value: string;
	onChange: (value: string) => void;
	label: string;
	placeholder: string;
};

// Filters a list as the user types. The label is for screen readers, the placeholder names what is searched
export const SearchField = ({
	value,
	onChange,
	label,
	placeholder,
}: SearchFieldProps) => (
	<label className="ds-search">
		<Icon name="search" />
		<input
			type="search"
			value={value}
			aria-label={label}
			placeholder={placeholder}
			onChange={(e) => onChange(e.target.value)}
		/>
	</label>
);

type TextFieldProps = {
	value: string;
	onChange: (value: string) => void;
	label: string;
	placeholder?: string;
	maxLength?: number;
	id?: string;
	disabled?: boolean;
	title?: string;
	inputMode?: InputHTMLAttributes<HTMLInputElement>["inputMode"];
	// A least width in characters, for a field in a table cell where nothing else gives it room
	width?: number;
};

const minWidthStyle = (width: number | undefined) =>
	width ? { minWidth: `${width}ch` } : undefined;

// One line of free text, sized to fill its row
export const TextField = ({
	onChange,
	label,
	width,
	...rest
}: TextFieldProps) => (
	<span className="ds-field ds-field-text" style={minWidthStyle(width)}>
		<input
			type="text"
			aria-label={label}
			onChange={(e) => onChange(e.target.value)}
			{...rest}
		/>
	</span>
);

type CheckboxProps = {
	label: string;
	checked: boolean;
	disabled?: boolean;
	onChange: (checked: boolean) => void;
};

// One choice that is on or off, such as letting the owner set the ticket price
export const Checkbox = ({
	label,
	checked,
	disabled,
	onChange,
}: CheckboxProps) => (
	<label className="ds-check">
		<input
			type="checkbox"
			checked={checked}
			disabled={disabled}
			onChange={(e) => onChange(e.target.checked)}
		/>
		{label}
	</label>
);

export type CheckOption = { id: string; label: string; locked?: boolean };

const toggled = (value: string[], id: string, checked: boolean) =>
	checked ? [...value, id] : value.filter((other) => other !== id);

// Several independent choices, such as the columns of a custom table. Locked options stay on
export const CheckboxGroup = ({
	label,
	options,
	value,
	onChange,
}: {
	label: string;
	options: CheckOption[];
	value: string[];
	onChange: (value: string[]) => void;
}) => (
	<fieldset className="ds-checks">
		<legend className="ds-sr-only">{label}</legend>
		{options.map((option) => (
			<Checkbox
				key={option.id}
				label={option.label}
				checked={option.locked === true || value.includes(option.id)}
				disabled={option.locked}
				onChange={(checked) => onChange(toggled(value, option.id, checked))}
			/>
		))}
	</fieldset>
);

type NumberFieldProps = {
	label: string;
	value: string;
	onChange: (value: string) => void;
	min: number;
	max: number;
	step?: number;
	prefix?: string;
	suffix?: string;
	decimals?: number;
	disabled?: boolean;
};

const parseNumber = (value: string) =>
	Number.parseFloat(value.replace(/,/g, ""));

const clampText = (
	value: string,
	{ min, max, decimals = 0 }: NumberFieldProps,
) => {
	const n = parseNumber(value);
	return Number.isNaN(n)
		? String(min)
		: String(Number(clamp(n, min, max).toFixed(decimals)));
};

// A value off the step grid, such as 41.83 with a step of 0.5, moves to the next grid line instead of carrying its offset
const GRID_EPSILON = 1e-9;
const stepped = (n: number, step: number, dir: -1 | 1) =>
	dir > 0
		? (Math.floor(n / step + GRID_EPSILON) + 1) * step
		: (Math.ceil(n / step - GRID_EPSILON) - 1) * step;

const StepButton = ({
	dir,
	props,
}: {
	dir: -1 | 1;
	props: NumberFieldProps;
}) => {
	const n = parseNumber(props.value);
	const atEdge = Number.isNaN(n) || (dir < 0 ? n <= props.min : n >= props.max);
	return (
		<button
			type="button"
			className="ds-field-step"
			aria-label={fill(
				dir < 0 ? uiStrings().controls.decrease : uiStrings().controls.increase,
				{ label: props.label },
			)}
			disabled={props.disabled || atEdge}
			onClick={() =>
				props.onChange(
					clampText(String(stepped(n, props.step ?? 1, dir)), props),
				)
			}
		>
			<Icon name={dir < 0 ? "minus" : "plus"} />
		</button>
	);
};

// A number the user types or steps. It clamps to its range when the field loses focus, so typing 1 on the way to 15 never snaps
export const NumberField = (props: NumberFieldProps) => {
	const [focused, setFocused] = useState(false);
	return (
		<span className={clsx("ds-field", focused && "ds-field-focus")}>
			{props.step ? <StepButton dir={-1} props={props} /> : null}
			{props.prefix ? (
				<span className="ds-field-prefix">{props.prefix}</span>
			) : null}
			<input
				type="text"
				inputMode={props.decimals ? "decimal" : "numeric"}
				aria-label={props.label}
				value={props.value}
				disabled={props.disabled}
				onFocus={() => setFocused(true)}
				onChange={(e) => props.onChange(e.target.value)}
				onBlur={() => {
					setFocused(false);
					props.onChange(clampText(props.value, props));
				}}
			/>
			{props.suffix ? (
				<span className="ds-field-suffix">{props.suffix}</span>
			) : null}
			{props.step ? <StepButton dir={1} props={props} /> : null}
		</span>
	);
};
