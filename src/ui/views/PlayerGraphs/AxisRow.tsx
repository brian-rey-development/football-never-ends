import type { ReactNode } from "react";
import { Button, Cluster, Select, Text } from "@fne/ui";
import type { DropdownOption } from "../../../common/dropdownTypes.ts";
import { copy } from "../../copy.ts";
import type { Col } from "../../../common/types/table.ts";

export type Axis = "x" | "y";

// Responsive labels list their forms from shortest to longest, and a select has room for the longest
const labelOf = (option: DropdownOption) =>
	Array.isArray(option.label) ? option.label.at(-1)!.text : option.label;

export const OptionSelect = ({
	label,
	value,
	options,
	onChange,
}: {
	label: string;
	value: string | number;
	options: readonly DropdownOption[];
	onChange: (value: string) => void;
}) => (
	<Select
		aria-label={label}
		value={value}
		onChange={(e) => onChange(e.target.value)}
	>
		{options.map((option) => (
			<option key={option.key} value={option.key}>
				{labelOf(option)}
			</option>
		))}
	</Select>
);

export type StatChoice = Pick<Col, "title" | "desc"> & { stat: string };

export const StatSelect = ({
	value,
	choices,
	onChange,
}: {
	value: string;
	choices: readonly StatChoice[];
	onChange: (stat: string) => void;
}) => (
	<Select
		aria-label={copy.terms.stats.label}
		value={value}
		onChange={(e) => onChange(e.target.value)}
	>
		{choices.map((choice) => (
			<option key={choice.stat} value={choice.stat} title={choice.desc}>
				{choice.desc === undefined
					? choice.title
					: `${choice.title} (${choice.desc})`}
			</option>
		))}
	</Select>
);

const AXIS_LABEL = {
	x: copy.terms.xAxis.label,
	y: copy.terms.yAxis.label,
};

// One axis of the plot: which season, kind of stat and stat it measures, with a draw of a random one
export const AxisRow = ({
	axis,
	onRandom,
	children,
}: {
	axis: Axis;
	onRandom: () => void;
	children: ReactNode;
}) => (
	<Cluster>
		<Text tone="sub">{AXIS_LABEL[axis]}</Text>
		{children}
		<Button onClick={onRandom}>{copy.terms.randomStat.label}</Button>
	</Cluster>
);
