import clsx from "clsx";
import type {
	InputHTMLAttributes,
	ReactNode,
	TextareaHTMLAttributes,
} from "react";

// A control with its name above it and an optional line of help below. The label points at the control by id, so a click on the name focuses it
export const FormField = ({
	label,
	htmlFor,
	hint,
	children,
}: {
	label: ReactNode;
	htmlFor?: string;
	hint?: ReactNode;
	children: ReactNode;
}) => (
	<div className="ds-formfield">
		<label className="ds-formlabel" htmlFor={htmlFor}>
			{label}
		</label>
		{children}
		{hint ? <div className="ds-formhint">{hint}</div> : null}
	</div>
);

// Several choices that belong together, named once, such as the phases to jump through
export const FieldGroup = ({
	label,
	hint,
	children,
}: {
	label: ReactNode;
	hint?: ReactNode;
	children: ReactNode;
}) => (
	<fieldset className="ds-formgroup">
		<legend className="ds-formlabel">{label}</legend>
		{children}
		{hint ? <div className="ds-formhint">{hint}</div> : null}
	</fieldset>
);

const GRID_CLASS = {
	1: "ds-formgrid ds-formgrid-1",
	2: "ds-formgrid ds-formgrid-2",
	3: "ds-formgrid ds-formgrid-3",
	4: "ds-formgrid ds-formgrid-4",
} as const;

// Fields side by side on a wide page and one under another on a narrow one
export const FormGrid = ({
	columns = 2,
	children,
}: {
	columns?: keyof typeof GRID_CLASS;
	children: ReactNode;
}) => <div className={GRID_CLASS[columns]}>{children}</div>;

// Controls and plain text joined into one bordered row, such as a name field beside the button that draws a random one
export const InputGroup = ({ children }: { children: ReactNode }) => (
	<div className="ds-inputgroup">{children}</div>
);

// Text fixed to the edge of an InputGroup, such as a currency sign or a unit
export const Addon = ({ children }: { children: ReactNode }) => (
	<span className="ds-addon">{children}</span>
);

type NativeInput = Omit<
	InputHTMLAttributes<HTMLInputElement>,
	"className" | "type" | "role" | "style" | "children"
>;

// An on or off setting that applies as soon as it flips. The label is for screen readers, the name sits beside it
export const Switch = ({ label, ...rest }: NativeInput & { label: string }) => (
	<input
		type="checkbox"
		role="switch"
		className="ds-switch"
		aria-label={label}
		{...rest}
	/>
);

// A value picked by dragging along a range, shown beside a figure that names it
export const Slider = ({ label, ...rest }: NativeInput & { label: string }) => (
	<input type="range" className="ds-slider" aria-label={label} {...rest} />
);

// A short value with an optional sign before it and a unit after it, right-aligned inside the bordered field, such as an amount in millions or a percentage
export const ValueField = ({
	label,
	prefix,
	suffix,
	...rest
}: NativeInput & { label: string; prefix?: string; suffix?: string }) => (
	<span className="ds-field ds-field-value">
		{prefix ? <span className="ds-field-prefix">{prefix}</span> : null}
		<input type="text" aria-label={label} {...rest} />
		{suffix ? <span className="ds-field-suffix">{suffix}</span> : null}
	</span>
);

// One line of free text that fills its row, with the browser's own change event for callers that already hold a handler for it
export const TextInput = ({
	label,
	...rest
}: NativeInput & { label: string }) => (
	<span className="ds-field ds-field-text">
		<input type="text" aria-label={label} {...rest} />
	</span>
);

// Several lines of free text
export const TextArea = ({
	label,
	...rest
}: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "className"> & {
	label: string;
}) => <textarea className="ds-textarea" aria-label={label} {...rest} />;

// Progress of work that takes a while. Active animates the bar while the work runs
export const ProgressBar = ({
	percent,
	label,
	active,
}: {
	percent: number;
	label: string;
	active?: boolean;
}) => (
	<div
		className={clsx("ds-progressbar", active && "ds-progressbar-active")}
		role="progressbar"
		aria-label={label}
		aria-valuenow={percent}
		aria-valuemin={0}
		aria-valuemax={100}
	>
		<div style={{ width: `${percent}%` }} />
	</div>
);
