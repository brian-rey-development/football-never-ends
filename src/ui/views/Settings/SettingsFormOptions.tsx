import { Sheet, TextButton } from "@fne/ui";
import { copy } from "../../copy.ts";
import { SettingEntry } from "./SettingRow.tsx";
import { CategorySection } from "./SettingsSection.tsx";
import {
	getVisibleCategories,
	settingIsEnabled,
	type State,
} from "./SettingsForm.tsx";
import type { NumPlayoffTeamsInfo } from "./useNumPlayoffTeams.ts";
import type {
	FieldType,
	HandleChange,
	HandleChangeRaw,
	Key,
	SettingDef,
} from "./types.ts";

const T = copy.settings.form;

export const godModeRequiredMessage = (
	godModeRequired?: "always" | "existingLeagueOnly",
) => {
	if (godModeRequired === "existingLeagueOnly") {
		return T.godModeRequiredNewLeague;
	}
	return T.godModeRequired;
};

export const inputStyle = {
	maxWidth: 150,
};

export const INPUT_MODES: Partial<Record<FieldType, "decimal" | "numeric">> = {
	float: "decimal",
	float1000: "decimal",
	floatOrNull: "decimal",
	int: "numeric",
	intOrNull: "numeric",
};

type FormProps = {
	disabled: boolean;
	godMode: boolean;
	handleChange: HandleChange;
	handleChangeRaw: HandleChangeRaw;
	newLeague?: boolean;
	numPlayoffTeamsInfo: NumPlayoffTeamsInfo;
	onCancelDefaultSetting?: (key: Key) => void;
	state: State;
	visibleCategories: ReturnType<typeof getVisibleCategories>;
};

type RowProps = FormProps & { setting: SettingDef; category: string };

const RestoreButton = ({
	setting,
	onCancelDefaultSetting,
}: Pick<RowProps, "setting" | "onCancelDefaultSetting">) =>
	onCancelDefaultSetting ? (
		<TextButton onClick={() => onCancelDefaultSetting(setting.key)}>
			{T.restoreDefault}
		</TextButton>
	) : null;

const FormRow = (props: RowProps) => {
	const { setting } = props;
	const enabled = settingIsEnabled(
		props.godMode,
		props.newLeague,
		setting.godModeRequired,
	);
	return (
		<SettingEntry
			setting={setting}
			draft={props}
			id={`settings-${props.category}-${setting.key}`}
			locked={!enabled}
			disabled={!enabled || props.disabled}
			trailing={<RestoreButton {...props} />}
		/>
	);
};

// The settings of the form, one section per category
const SettingsFormOptions = (props: FormProps) => (
	<Sheet>
		{props.visibleCategories.map((category) => (
			<CategorySection
				key={category.name}
				category={category.name}
				count={category.settings.length}
				playoffTeams={props.numPlayoffTeamsInfo.value}
			>
				{category.settings.map((setting) => (
					<FormRow
						key={setting.key}
						{...props}
						setting={setting}
						category={category.name}
					/>
				))}
			</CategorySection>
		))}
	</Sheet>
);

export default SettingsFormOptions;
