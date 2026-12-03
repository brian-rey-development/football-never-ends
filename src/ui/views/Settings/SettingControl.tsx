import type { ReactNode } from "react";
import { Select } from "@fne/ui";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import {
	godModeRequiredMessage,
	INPUT_MODES,
	inputStyle,
} from "./SettingsFormOptions.tsx";
import type { Decoration, FieldType, SettingDef, Values } from "./types.ts";
import { BoxScoresEditor } from "./BoxScoresEditor.tsx";
import type { SettingsDraft } from "./useSettingsDraft.ts";

const PERCENT_PER_UNIT = 100;
const RANGE_STEP = 0.05;

type ControlProps = {
	setting: SettingDef;
	draft: SettingsDraft;
	id: string;
	locked: boolean;
	disabled: boolean;
};

type FieldProps = ControlProps & { value: string };

type ValuesProps = FieldProps & { values: Values };

const commonProps = ({
	setting,
	draft,
	id,
	locked,
	disabled,
}: ControlProps) => ({
	id,
	disabled,
	title: locked ? godModeRequiredMessage(setting.godModeRequired) : undefined,
	onChange: draft.handleChange(setting.key, setting.type),
});

const affixes = (decoration: Decoration | undefined) => {
	if (decoration === "currency") {
		return {
			prefix: copy.settings.units.currencyPrefix,
			suffix: copy.settings.units.currencySuffix,
		};
	}
	return {
		prefix: undefined,
		suffix: decoration === "percent" ? copy.settings.units.percent : undefined,
	};
};

const Options = ({ values }: { values: Values }) => (
	<>
		{values.map(({ key, value }) => (
			<option key={key} value={key}>
				{value}
			</option>
		))}
	</>
);

const SwitchControl = (props: FieldProps) => (
	<input
		type="checkbox"
		role="switch"
		className="ds-switch"
		checked={props.value === "true"}
		{...commonProps(props)}
	/>
);

const SelectControl = (props: ValuesProps) => (
	<Select value={props.value} {...commonProps(props)}>
		<Options values={props.values} />
	</Select>
);

const CustomField = ({
	common,
	custom,
	text,
}: {
	common: ReturnType<typeof commonProps>;
	custom: boolean;
	text: string;
}) => (
	<span className="ds-field">
		<input
			type="text"
			inputMode="decimal"
			title={common.title}
			disabled={common.disabled || !custom}
			onChange={common.onChange}
			value={text}
		/>
	</span>
);

const CustomValueControl = (props: ValuesProps) => {
	const [isCustom, text]: [boolean, string] = JSON.parse(props.value);
	const custom = isCustom || props.values.every(({ key }) => key !== text);
	const common = commonProps(props);
	return (
		<div className="ds-setting-pair">
			<Select {...common} value={custom ? "custom" : text}>
				<Options values={props.values} />
				<option value="custom">{copy.settings.units.custom}</option>
			</Select>
			<CustomField common={common} custom={custom} text={text} />
		</div>
	);
};

const percentText = (value: string) =>
	`${Math.round(helpers.localeParseFloat(value) * PERCENT_PER_UNIT)}${copy.settings.units.percent}`;

const RangeControl = (props: FieldProps) => (
	<div className="ds-setting-pair">
		<input
			type="range"
			className="ds-slider"
			min={0}
			max={1}
			step={RANGE_STEP}
			value={props.value}
			{...commonProps(props)}
		/>
		<span className="ds-setting-figure">{percentText(props.value)}</span>
	</div>
);

const TextControl = (props: FieldProps) => (
	<span className="ds-field ds-field-text">
		<input type="text" value={props.value} {...commonProps(props)} />
	</span>
);

const NumberControl = (props: FieldProps) => {
	const { decoration, type } = props.setting;
	const { prefix, suffix } = affixes(decoration);
	return (
		<span className="ds-field">
			{prefix ? <span className="ds-field-prefix">{prefix}</span> : null}
			<input
				type="text"
				inputMode={INPUT_MODES[type]}
				value={props.value}
				{...commonProps(props)}
			/>
			{suffix ? <span className="ds-field-suffix">{suffix}</span> : null}
		</span>
	);
};

const ValuesControl = (props: ValuesProps) =>
	props.setting.type === "floatValuesOrCustom" ? (
		<CustomValueControl {...props} />
	) : (
		<SelectControl {...props} />
	);

const SIMPLE_CONTROLS: Partial<
	Record<FieldType, (props: FieldProps) => ReactNode>
> = {
	bool: SwitchControl,
	rangePercent: RangeControl,
};

const TEXT_TYPES: FieldType[] = ["string", "jsonString"];

const FieldControl = (props: FieldProps) => {
	const { type, values } = props.setting;
	const Simple = SIMPLE_CONTROLS[type];
	if (Simple) {
		return Simple(props);
	}
	if (values) {
		return <ValuesControl {...props} values={values} />;
	}
	return TEXT_TYPES.includes(type) ? (
		<TextControl {...props} />
	) : (
		<NumberControl {...props} />
	);
};

type CustomForm = NonNullable<SettingDef["customForm"]>;

const LegacyControl = ({
	customForm,
	setting,
	draft,
	id,
	disabled,
}: ControlProps & { customForm: CustomForm }) => (
	<div className="ds-setting-legacy">
		{customForm({
			disabled,
			godModeRequired: setting.godModeRequired,
			handleChange: draft.handleChange,
			handleChangeRaw: draft.handleChangeRaw,
			id,
			inputStyle,
			state: draft.state,
		})}
	</div>
);

// Custom editors rebuilt for football on the library controls. The rest keep their shared legacy markup
const FOOTBALL_EDITORS: Partial<
	Record<SettingDef["key"], (props: ControlProps) => ReactNode>
> = {
	saveOldBoxScores: BoxScoresEditor,
};

// The input that edits one setting, chosen by its field type. Custom editors keep their legacy markup inside a scoped wrapper unless football has its own
export const SettingControl = (props: ControlProps) => {
	const Editor = FOOTBALL_EDITORS[props.setting.key];
	if (Editor) {
		return Editor(props);
	}
	if (props.setting.customForm) {
		return <LegacyControl {...props} customForm={props.setting.customForm} />;
	}
	const value = props.draft.state[props.setting.key];
	return typeof value === "string" ? (
		<FieldControl {...props} value={value} />
	) : null;
};
