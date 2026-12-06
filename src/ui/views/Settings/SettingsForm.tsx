import { useState, type SubmitEvent, useEffect } from "react";
import { Button, Cluster, SaveBar, SearchField, Split, Stack } from "@fne/ui";
import { copy } from "../../copy.ts";
import { showNotification } from "../../util/showNotification.ts";
import { localActions } from "../../util/local.ts";
import { settings } from "./settings.tsx";
import type { Key } from "./types.ts";
import type { Settings } from "../../../common/settingsTypes.ts";
import SettingsFormOptions from "./SettingsFormOptions.tsx";
import { getVisibleCategories } from "./rules.ts";
import useSettingsFormState from "./useSettingsFormState.ts";
import { buildSettings } from "./buildSettings.ts";
import { filterSettingsByText } from "./settingsSearch.ts";
import { useGodModeToggle } from "./useGodModeToggle.ts";
import { useNumPlayoffTeams } from "./useNumPlayoffTeams.ts";

const T = copy.settings.form;

const showError = (text: string) => {
	showNotification({ type: "error", text, persistent: true });
};

const submitSettings = async ({
	build,
	callback,
}: {
	build: () => Promise<Settings>;
	callback: (settings: Settings) => void | Promise<void>;
}) => {
	let output;
	try {
		output = await build();
	} catch (error) {
		showError(error.message);
		return;
	}

	try {
		await callback(output);
	} catch (error) {
		console.error(error);
		showError(error.message);
	}
};

type ToolbarProps = {
	filterText: string;
	setFilterText: (text: string) => void;
	submitting: boolean;
	godMode: boolean;
	onToggleGodMode: (() => void) | undefined;
	onToggleLocked: (() => void) | undefined;
	showLocked: boolean;
};

const FormToolbar = (props: ToolbarProps) => (
	<Split>
		<Cluster>
			{props.onToggleGodMode ? (
				<Button disabled={props.submitting} onClick={props.onToggleGodMode}>
					{props.godMode ? T.disableGodMode : T.enableGodMode}
				</Button>
			) : null}
			{props.onToggleGodMode && props.onToggleLocked ? (
				<Button disabled={props.submitting} onClick={props.onToggleLocked}>
					{props.showLocked ? T.hideGodModeSettings : T.showGodModeSettings}
				</Button>
			) : null}
		</Cluster>
		<SearchField
			value={props.filterText}
			onChange={props.setFilterText}
			label={T.filterPlaceholder}
			placeholder={T.filterPlaceholder}
		/>
	</Split>
);

const SettingsForm = ({
	onBack,
	onCancel,
	onCancelDefaultSetting,
	onSave,
	onUpdateExtra,
	hasPlayers,
	newLeague,
	saveDisabled,
	saveText = copy.settings.save,
	initialSettings,
	settingsShown,
	defaultNewLeagueSettings,
	alwaysShowGodModeSettings,
	hideGodModeToggle,
}: {
	// Like onCancel, but keeps the edits rather than discarding them. Only validates settings that were changed.
	onBack?: (settings: Settings) => void | Promise<void>;
	onCancel?: () => void;
	onCancelDefaultSetting?: (key: Key) => void;
	onSave: (settings: Settings) => void | Promise<void>;
	onUpdateExtra?: () => void;
	hasPlayers?: boolean;
	newLeague?: boolean;
	saveDisabled?: boolean;
	saveText?: string;
	initialSettings: Settings;
	// The jump list and the modal layout no longer exist, callers outside this group still pass these
	hideShortcuts?: boolean;
	defaultNewLeagueSettings?: boolean;
	alwaysShowGodModeSettings?: boolean;
	isInsideModal?: boolean;
	hideGodModeToggle?: boolean;

	// Used to filter displayed settings, for the DefaultSettings page
	settingsShown?: Readonly<Key[]>;
}) => {
	useEffect(() => {
		localActions.update({
			stickyFormButtons: true,
		});

		return () => {
			localActions.update({
				stickyFormButtons: false,
			});
		};
	}, []);

	const [showGodModeSettings, setShowGodModeSettings] = useState(true);

	const { godMode, handleChange, handleChangeRaw, state, setState } =
		useSettingsFormState({
			initialSettings,
			onUpdateExtra,
		});

	const handleGodModeToggle = useGodModeToggle({
		state,
		setState,
		initialSettings,
		confirmText: copy.settings.godMode.confirm,
		okText: copy.settings.godMode.confirmOk,
	});

	const [filterText, setFilterText] = useState("");

	const isShown = (key: Key) => !settingsShown || settingsShown.includes(key);

	// Filter out the new league only ones when appropriate
	const contextSettings = settings.filter((setting) => {
		return (
			!setting.showOnlyIf ||
			setting.showOnlyIf({
				hasPlayers,
				newLeague,
			})
		);
	});
	const filteredSettings = contextSettings.filter((setting) =>
		isShown(setting.key),
	);

	// Includes settings not in the form if they depend on settings that are
	const validatedSettings = contextSettings.filter(
		(setting) => isShown(setting.key) || setting.validateWith?.some(isShown),
	);

	// filteredSettings - removes ones not appropriate for this context, like new league only settings
	// filteredSettings2 - handles the filter/search bar in the UI
	const filteredSettings2 = filterSettingsByText(filteredSettings, filterText);

	const [submitting, setSubmitting] = useState(false);

	// Validates the form, then passes the parsed settings to the callback
	const submitWith = async (
		callback: (settings: Settings) => void | Promise<void>,
		{ onlyValidateChanged = false } = {},
	) => {
		setSubmitting(true);
		await submitSettings({
			build: () =>
				buildSettings({
					state,
					filteredSettings,
					validatedSettings,
					initialSettings,
					defaultNewLeagueSettings,
					onlyValidateChanged,
				}),
			callback,
		});
		setSubmitting(false);
	};

	const handleFormSubmit = async (event: SubmitEvent) => {
		event.preventDefault();
		await submitWith(onSave);
	};

	const visibleCategories = getVisibleCategories({
		godMode,
		filteredSettings: filteredSettings2,
		newLeague,
		showGodModeSettings,
	});

	const toggleGodModeSettings = () => {
		setShowGodModeSettings((show) => !show);
	};

	const showGodModeSettingsButton = !godMode && !alwaysShowGodModeSettings;

	const numPlayoffTeamsInfo = useNumPlayoffTeams(state, initialSettings.confs);

	return (
		<form onSubmit={handleFormSubmit}>
			<Stack gap="md">
				<FormToolbar
					filterText={filterText}
					setFilterText={setFilterText}
					submitting={submitting}
					godMode={godMode}
					onToggleGodMode={hideGodModeToggle ? undefined : handleGodModeToggle}
					onToggleLocked={
						showGodModeSettingsButton ? toggleGodModeSettings : undefined
					}
					showLocked={showGodModeSettings}
				/>
				<SettingsFormOptions
					disabled={submitting}
					godMode={godMode}
					handleChange={handleChange}
					handleChangeRaw={handleChangeRaw}
					newLeague={newLeague}
					numPlayoffTeamsInfo={numPlayoffTeamsInfo}
					onCancelDefaultSetting={onCancelDefaultSetting}
					state={state}
					visibleCategories={visibleCategories}
				/>
				<SaveBar status={undefined}>
					{onBack ? (
						<Button
							disabled={submitting}
							onClick={() => {
								void submitWith(onBack, { onlyValidateChanged: true });
							}}
						>
							{copy.settings.newLeague.back}
						</Button>
					) : null}
					{onCancel ? (
						<Button disabled={submitting} onClick={onCancel}>
							{copy.buttons.cancel}
						</Button>
					) : null}
					<Button
						variant="primary"
						type="submit"
						disabled={submitting || saveDisabled}
					>
						{saveText}
					</Button>
				</SaveBar>
			</Stack>
		</form>
	);
};

export default SettingsForm;
