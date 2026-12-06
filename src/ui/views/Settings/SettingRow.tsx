import { Disclosure, Icon, SettingItem, Tag, TextButton, Text } from "@fne/ui";
import type { ReactNode } from "react";
import { copy, fill } from "../../copy.ts";
import { settingIsEnabled } from "./SettingsForm.tsx";
import type { SettingDef } from "./types.ts";
import { SettingControl, type ControlDraft } from "./SettingControl.tsx";
import { isChanged, isWide, settingKeys, settingLabel } from "./model.ts";
import type { SettingsPageModel } from "./useSettingsPage.ts";

const ROW = copy.settings.row;

const LockMark = () => (
	<>
		<Icon name="lock" />
		<Tag>{ROW.godMode}</Tag>
	</>
);

const SettingNotes = ({ setting }: { setting: SettingDef }) => (
	<>
		{setting.description ? (
			<Text tone="sub" as="div">
				{setting.description}
			</Text>
		) : null}
		{setting.descriptionLong ? (
			<Disclosure closedLabel={ROW.more} openLabel={ROW.less}>
				{setting.descriptionLong}
			</Disclosure>
		) : null}
	</>
);

const SettingName = ({
	setting,
	locked,
}: {
	setting: SettingDef;
	locked: boolean;
}) => (
	<>
		<strong>{settingLabel(setting.name)}</strong>
		{locked ? <LockMark /> : null}
	</>
);

type EntryProps = {
	setting: SettingDef;
	draft: ControlDraft;
	id: string;
	locked: boolean;
	disabled: boolean;
	// Beside the control, such as the button that puts the setting back
	trailing?: ReactNode;
};

// One setting with its name, notes and control, shared by the settings page and the forms in dialogs
export const SettingEntry = (props: EntryProps) => (
	<SettingItem
		name={<SettingName setting={props.setting} locked={props.locked} />}
		htmlFor={props.id}
		notes={<SettingNotes setting={props.setting} />}
		wide={isWide(props.setting)}
		locked={props.locked}
	>
		<SettingControl
			setting={props.setting}
			draft={props.draft}
			id={props.id}
			locked={props.locked}
			disabled={props.disabled}
		/>
		{props.trailing}
	</SettingItem>
);

type RowProps = { setting: SettingDef; page: SettingsPageModel };

const ResetButton = ({ setting, page }: RowProps) => (
	<TextButton
		aria-label={fill(ROW.resetLabel, { name: settingLabel(setting.name) })}
		onClick={() => page.draft.reset(settingKeys(setting))}
	>
		{ROW.reset}
	</TextButton>
);

// A changed setting shows its reset button, so the row needs no mark of its own
export const SettingRow = ({ setting, page }: RowProps) => {
	const { draft } = page;
	const locked = !settingIsEnabled(
		draft.godMode,
		page.isNewLeague,
		setting.godModeRequired,
	);
	return (
		<SettingEntry
			setting={setting}
			draft={draft}
			id={`setting-${setting.key}`}
			locked={locked}
			disabled={locked || page.submitting}
			trailing={
				isChanged(setting, draft.changed) ? (
					<ResetButton setting={setting} page={page} />
				) : null
			}
		/>
	);
};
