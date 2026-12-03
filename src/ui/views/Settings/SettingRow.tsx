import clsx from "clsx";
import { Icon, Tag, TextButton, Text } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { settingIsEnabled } from "./SettingsForm.tsx";
import type { SettingDef } from "./types.ts";
import { Disclosure } from "./Disclosure.tsx";
import { SettingControl } from "./SettingControl.tsx";
import { isChanged, isWide, settingKeys, settingLabel } from "./model.ts";
import type { SettingsPageModel } from "./useSettingsPage.ts";

const ROW = copy.settings.row;

type RowProps = { setting: SettingDef; page: SettingsPageModel };

type StateProps = RowProps & {
	id: string;
	locked: boolean;
	changed: boolean;
};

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

const SettingText = ({ setting, id, locked }: Omit<StateProps, "page">) => (
	<div className="ds-setting-text">
		<label htmlFor={id}>
			<strong>{settingLabel(setting.name)}</strong>
			{locked ? <LockMark /> : null}
		</label>
		<SettingNotes setting={setting} />
	</div>
);

const ResetButton = ({ setting, page }: RowProps) => (
	<TextButton
		aria-label={fill(ROW.resetLabel, { name: settingLabel(setting.name) })}
		onClick={() => page.draft.reset(settingKeys(setting))}
	>
		{ROW.reset}
	</TextButton>
);

const RowControl = (props: StateProps) => (
	<div className="ds-setting-control">
		<SettingControl
			setting={props.setting}
			draft={props.page.draft}
			id={props.id}
			locked={props.locked}
			disabled={props.locked || props.page.submitting}
		/>
		{props.changed ? <ResetButton {...props} /> : null}
	</div>
);

// A changed setting shows its reset button, so the row needs no mark of its own
const rowClass = (setting: SettingDef, locked: boolean) =>
	clsx(
		"ds-setting",
		locked && "ds-setting-locked",
		isWide(setting) && "ds-setting-wide",
	);

// One setting: its name and explanation on the left, its control on the shared right edge, and a reset once it differs from what was loaded
export const SettingRow = ({ setting, page }: RowProps) => {
	const { draft } = page;
	const state = {
		setting,
		page,
		id: `setting-${setting.key}`,
		locked: !settingIsEnabled(
			draft.godMode,
			page.isNewLeague,
			setting.godModeRequired,
		),
		changed: isChanged(setting, draft.changed),
	};
	return (
		<li className={rowClass(setting, state.locked)}>
			<SettingText {...state} />
			<RowControl {...state} />
		</li>
	);
};
