import clsx from "clsx";
import type { ReactNode } from "react";
import { Tip } from "../text/Tip.tsx";
import { Text } from "../text/Text.tsx";

type FieldProps = {
	label: string;
	// What the control means when its label cannot say, in a short line under the control
	hint?: ReactNode;
	// A definition on the label itself, as for any term
	tip?: ReactNode;
	// What is wrong with the value, shown under the control and repeated in words so color never carries it alone
	error?: ReactNode;
	children: ReactNode;
};

// One labelled control, with the label above it and the hint or error below. The label wraps the control, so clicking the label focuses it
export const Field = ({ label, hint, tip, error, children }: FieldProps) => (
	<label className="ds-formfield">
		<span className="ds-formfield-label">
			{tip ? <Tip tip={tip}>{label}</Tip> : label}
		</span>
		{children}
		{error ? (
			<Text tone="alert" as="span" className="ds-formfield-note">
				{error}
			</Text>
		) : null}
		{hint ? (
			<Text tone="sub" as="span" className="ds-formfield-note">
				{hint}
			</Text>
		) : null}
	</label>
);

// Several controls that answer one question, such as a pair of colors or a group of radios, under one label. A field cannot wrap them because a label can name only one control
export const FieldGroup = ({
	label,
	hint,
	children,
}: {
	label: string;
	hint?: ReactNode;
	children: ReactNode;
}) => (
	<fieldset className="ds-formfield ds-formgroup">
		<legend className="ds-formfield-label">{label}</legend>
		{children}
		{hint ? (
			<Text tone="sub" as="span" className="ds-formfield-note">
				{hint}
			</Text>
		) : null}
	</fieldset>
);

export type FormColumns = 1 | 2 | 3 | 4;

const COLUMNS_CLASS: Record<FormColumns, string> = {
	1: "ds-formgrid ds-formgrid-1",
	2: "ds-formgrid ds-formgrid-2",
	3: "ds-formgrid ds-formgrid-3",
	4: "ds-formgrid ds-formgrid-4",
};

// Fields in even columns that stack on a narrow screen, so a long form reads as rows of short ones
export const FormGrid = ({
	columns = 2,
	children,
}: {
	columns?: FormColumns;
	children: ReactNode;
}) => <div className={COLUMNS_CLASS[columns]}>{children}</div>;

type TextAreaProps = {
	value: string;
	onChange: (value: string) => void;
	label: string;
	placeholder?: string;
	rows?: number;
	disabled?: boolean;
	// Code and data are easier to read and edit in a fixed-width face
	mono?: boolean;
};

// Several lines of free text, sized to fill its row
export const TextArea = ({
	value,
	onChange,
	label,
	placeholder,
	rows = 4,
	disabled,
	mono,
}: TextAreaProps) => (
	<textarea
		className={clsx("ds-textarea", mono && "ds-textarea-mono")}
		value={value}
		aria-label={label}
		placeholder={placeholder}
		rows={rows}
		disabled={disabled}
		onChange={(e) => onChange(e.target.value)}
	/>
);

export type RadioOption<T extends string> = {
	id: T;
	label: string;
	hint?: string;
	disabled?: boolean;
};

type RadioGroupProps<T extends string> = {
	label: string;
	options: RadioOption<T>[];
	value: T;
	onChange: (id: T) => void;
};

const RadioHint = ({ children }: { children: ReactNode }) => (
	<Text tone="sub" as="span" className="ds-radio-hint">
		{children}
	</Text>
);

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
			{option.hint ? <RadioHint>{option.hint}</RadioHint> : null}
		</span>
	</label>
);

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
