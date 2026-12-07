import type { ReactNode } from "react";
import type { View } from "@fne/contract";
import {
	Button,
	ButtonLink,
	Cluster,
	DecisionFlowLayout,
	Menu,
	Panel,
	Select,
	Stack,
	Text,
	type MenuItem,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { realtimeUpdate } from "../../util/realtimeUpdate.ts";
import { settings } from "../Settings/settings.tsx";
import SettingsForm from "../Settings/SettingsForm.tsx";
import { ExportButton } from "./ExportButton.tsx";
import { ImportButton } from "./ImportButton.tsx";
import {
	useDefaultSettingsState,
	type DefaultSettingsState,
} from "./useDefaultSettingsState.ts";

const T = copy.defaultNewLeagueSettings;

type StateProps = { state: DefaultSettingsState };

const categoriesOf = (offered: DefaultSettingsState["offered"]) =>
	Array.from(Map.groupBy(offered, (row) => row.category));

const AddSetting = ({ state }: StateProps) => (
	<Select
		aria-label={T.selectPlaceholder}
		value=""
		onChange={(event) => {
			const picked = settings.find((s) => s.key === event.target.value);
			if (picked) {
				state.addKeys([picked.key]);
			}
		}}
	>
		<option value="">{T.selectPlaceholder}</option>
		{categoriesOf(state.offered).map(([category, rows]) => (
			<optgroup key={category} label={category}>
				{rows.map((row) => (
					<option key={row.key} value={row.key}>
						{row.name}
					</option>
				))}
			</optgroup>
		))}
	</Select>
);

const addAllItems = (state: DefaultSettingsState): MenuItem[] => [
	{
		id: "all",
		label: T.allSettings,
		icon: "plus",
		onSelect: () => state.addKeys(settings.map((setting) => setting.key)),
	},
	...categoriesOf(state.offered).map(([category]) => ({
		id: category,
		label: category,
		icon: "plus" as const,
		onSelect: () =>
			state.addKeys(
				settings
					.filter((setting) => setting.category === category)
					.map((setting) => setting.key),
			),
	})),
];

const ImportError = ({ message }: { message: string | undefined }): ReactNode =>
	message ? (
		<Text tone="worse" as="p">
			{fill(T.importError, { message })}
		</Text>
	) : null;

const Picker = ({ state }: StateProps) => (
	<Panel title={T.pickerTitle}>
		<Stack gap="md">
			<Text tone="sub" as="p">
				{T.intro} {T.introDetail}
			</Text>
			<Cluster gap="sm">
				<AddSetting state={state} />
				<Menu label={T.addAll} trigger={T.addAll} items={addAllItems(state)} />
				<Button onClick={state.clear}>{T.clearAll}</Button>
			</Cluster>
			<ImportError message={state.importError} />
		</Stack>
	</Panel>
);

const HeaderActions = ({ state }: StateProps) => (
	<>
		<ButtonLink href="/settings">{copy.globalSettings.title}</ButtonLink>
		<ImportButton
			onBeforeImport={() => state.setImportError(undefined)}
			onError={state.setImportError}
			onImport={state.importSettings}
		/>
		<ExportButton dirty={state.dirty} />
	</>
);

const DefaultNewLeagueSettings = (props: View<"defaultNewLeagueSettings">) => {
	const state = useDefaultSettingsState(props);
	return (
		<DecisionFlowLayout
			header={{
				title: T.title,
				meta: T.details,
				actions: <HeaderActions state={state} />,
			}}
			wide
		>
			<Picker state={state} />
			<SettingsForm
				key={state.importCount}
				onSave={state.save}
				onCancel={() => realtimeUpdate([], "/settings")}
				onCancelDefaultSetting={state.remove}
				onUpdateExtra={() => state.setDirty(true)}
				saveText={T.saveText}
				initialSettings={state.initialSettings}
				settingsShown={state.shown}
				alwaysShowGodModeSettings
				hasPlayers
				newLeague
				defaultNewLeagueSettings
			/>
		</DecisionFlowLayout>
	);
};

export default DefaultNewLeagueSettings;
