import clsx from "clsx";
import { Text } from "../text/Text.tsx";
import { Tip } from "../text/Tip.tsx";
import type {
	InputHTMLAttributes,
	ReactNode,
	TextareaHTMLAttributes,
} from "react";

type FormFieldProps = {
	label: ReactNode;
	// Points the label at a control by id. Without it the label wraps the control, which then must be the only one inside
	htmlFor?: string;
	hint?: ReactNode;
	// A definition on the label itself, as for any term
	tip?: ReactNode;
	// What is wrong with the value, in words, so color never carries it alone
	error?: ReactNode;
	// A small muted name over a control that fills the width, for fields in a side sheet or a settings panel beside a table
	compact?: boolean;
	children: ReactNode;
};

const fieldClass = (compact: boolean | undefined) =>
	clsx("ds-formfield", compact && "ds-formfield-compact");

const FieldNotes = ({
	hint,
	error,
}: Pick<FormFieldProps, "hint" | "error">) => (
	<>
		{error ? (
			<Text tone="alert" as="span" className="ds-formhint">
				{error}
			</Text>
		) : null}
		{hint ? <span className="ds-formhint">{hint}</span> : null}
	</>
);

// A control with its name above it and an optional line of help or error below, so a click on the name focuses the control
const FieldName = ({ label, tip }: Pick<FormFieldProps, "label" | "tip">) =>
	tip ? <Tip tip={tip}>{label}</Tip> : label;

const LinkedField = ({ htmlFor, ...props }: FormFieldProps) => (
	<div className={fieldClass(props.compact)}>
		<label className="ds-formlabel" htmlFor={htmlFor}>
			<FieldName label={props.label} tip={props.tip} />
		</label>
		{props.children}
		<FieldNotes hint={props.hint} error={props.error} />
	</div>
);

const WrappingField = (props: FormFieldProps) => (
	<label className={fieldClass(props.compact)}>
		<span className="ds-formlabel">
			<FieldName label={props.label} tip={props.tip} />
		</span>
		{props.children}
		<FieldNotes hint={props.hint} error={props.error} />
	</label>
);

export const FormField = (props: FormFieldProps) =>
	props.htmlFor ? <LinkedField {...props} /> : <WrappingField {...props} />;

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

export type FormColumns = keyof typeof GRID_CLASS;

// Fields side by side on a wide page and one under another on a narrow one
export const FormGrid = ({
	columns = 2,
	children,
}: {
	columns?: FormColumns;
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

// Several lines of free text. Mono sets code and data in a fixed-width face, where they are easier to read and edit
export const TextArea = ({
	label,
	mono,
	...rest
}: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "className"> & {
	label: string;
	mono?: boolean;
}) => (
	<textarea
		className={clsx("ds-textarea", mono && "ds-textarea-mono")}
		aria-label={label}
		{...rest}
	/>
);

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

export type RadioOption<T extends string> = {
	id: T;
	label: string;
	hint?: string;
	disabled?: boolean;
};

type RadioItemProps<T extends string> = {
	option: RadioOption<T>;
	checked: boolean;
	onChange: (id: T) => void;
};

const RadioItem = <T extends string>({
	option,
	checked,
	onChange,
}: RadioItemProps<T>) => (
	<label className="ds-radio">
		<input
			type="radio"
			checked={checked}
			disabled={option.disabled}
			onChange={() => onChange(option.id)}
		/>
		<span>
			{option.label}
			{option.hint ? <span className="ds-formhint">{option.hint}</span> : null}
		</span>
	</label>
);

type RadioGroupProps<T extends string> = {
	label: string;
	options: RadioOption<T>[];
	value: T;
	onChange: (id: T) => void;
};

// One choice out of a few that each need a sentence of explanation, listed down the page. A short list of one-word choices fits Segmented
export const RadioGroup = <T extends string>(props: RadioGroupProps<T>) => (
	<FieldGroup label={props.label}>
		<div className="ds-radios">
			{props.options.map((option) => (
				<RadioItem
					key={option.id}
					option={option}
					checked={option.id === props.value}
					onChange={props.onChange}
				/>
			))}
		</div>
	</FieldGroup>
);
