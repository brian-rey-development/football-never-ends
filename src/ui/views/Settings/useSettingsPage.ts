import { useEffect, useMemo, useState, type SubmitEvent } from "react";
import type { Settings } from "../../../common/settingsTypes.ts";
import { copy } from "../../copy.ts";
import { showNotification } from "../../util/showNotification.ts";
import { buildSettings } from "./buildSettings.ts";
import { settings } from "./settings.tsx";
import { settingIsEnabled } from "./SettingsForm.tsx";
import { filterSettingsByText, hasSearchText } from "./settingsSearch.ts";
import type { SettingDef } from "./types.ts";
import { useGodModeToggle } from "./useGodModeToggle.ts";
import { useNumPlayoffTeams } from "./useNumPlayoffTeams.ts";
import {
	changeCount,
	groupStats,
	selectedGroup,
	visibleSections,
	type GroupId,
} from "./model.ts";
import { useSettingsDraft, type SettingsDraft } from "./useSettingsDraft.ts";

type SaveCallback = (settings: Settings) => void | Promise<void>;

type NewLeagueContext = {
	hasPlayers: boolean;
	saveText: string;
	onBack: SaveCallback;
};

export type PageProps = {
	initialSettings: Settings;
	onSave: SaveCallback;
	onDirtyChange?: (dirty: boolean) => void;
	newLeague?: NewLeagueContext;
};

type ContextSettings = { all: SettingDef[]; editable: SettingDef[] };

// Hidden settings are still saved, because another setting edits them
const useContextSettings = (newLeague?: NewLeagueContext): ContextSettings => {
	const isNew = newLeague !== undefined;
	const hasPlayers = !!newLeague?.hasPlayers;
	return useMemo(() => {
		const context = isNew ? { newLeague: true, hasPlayers } : {};
		const all = settings.filter(
			(setting) => !setting.showOnlyIf || setting.showOnlyIf(context),
		);
		return { all, editable: all.filter((setting) => !setting.hidden) };
	}, [isNew, hasPlayers]);
};

const useSettingsFilters = () => {
	const [query, setQuery] = useState("");
	const [showLocked, setShowLocked] = useState(true);
	const [group, setGroup] = useState<GroupId>("season");
	const select = (id: GroupId) => {
		setQuery("");
		setGroup(id);
	};
	return { query, setQuery, showLocked, setShowLocked, group, select };
};

type Filters = ReturnType<typeof useSettingsFilters>;

const useVisibleSettings = (
	draft: SettingsDraft,
	filters: Filters,
	context: ContextSettings,
	isNewLeague: boolean,
) => {
	const shown = context.editable.filter(
		(setting) =>
			filters.showLocked ||
			settingIsEnabled(draft.godMode, isNewLeague, setting.godModeRequired),
	);
	const matched = filterSettingsByText(shown, filters.query);
	const stats = groupStats(matched, draft.changed);
	const searching = hasSearchText(filters.query);
	const selected = selectedGroup(stats, filters.group, searching);
	return {
		stats,
		selected,
		sections: visibleSections(matched, selected),
		unsaved: changeCount(context.editable, draft.changed),
	};
};

const showError = (text: string) => {
	showNotification({ type: "error", text, persistent: true });
};

type SubmitArgs = {
	draft: SettingsDraft;
	initialSettings: Settings;
	context: ContextSettings;
};

const useSubmitting = ({ draft, initialSettings, context }: SubmitArgs) => {
	const [submitting, setSubmitting] = useState(false);
	const run = async (callback: SaveCallback, onlyValidateChanged = false) => {
		setSubmitting(true);
		try {
			await callback(
				await buildSettings({
					state: draft.state,
					filteredSettings: context.all,
					validatedSettings: context.all,
					initialSettings,
					onlyValidateChanged,
				}),
			);
			draft.markSaved();
		} catch (error) {
			showError(error.message);
		}
		setSubmitting(false);
	};
	return { submitting, run };
};

const useSettingsActions = (args: SubmitArgs, props: PageProps) => {
	const { submitting, run } = useSubmitting(args);
	const submit = async (event: SubmitEvent) => {
		event.preventDefault();
		await run(props.onSave);
	};
	const onBack = props.newLeague?.onBack;
	// Going back keeps the edits for the new league screen, so only the settings the user touched have to be valid yet
	const back = onBack ? () => void run(onBack, true) : undefined;
	return { submitting, submit, back };
};

const useGodMode = (draft: SettingsDraft, initialSettings: Settings) =>
	useGodModeToggle({
		state: draft.state,
		setState: draft.setState,
		initialSettings,
		confirmText: copy.settings.godMode.confirm,
		okText: copy.settings.godMode.confirmOk,
	});

const useReportDirty = (dirty: boolean, onChange: PageProps["onDirtyChange"]) =>
	useEffect(() => onChange?.(dirty), [dirty, onChange]);

// Everything the settings page shows and does, gathered so the components below only draw it. A new league shows its own setup settings and leaves God mode settings open
export const useSettingsPage = (props: PageProps) => {
	const { initialSettings, newLeague } = props;
	const isNewLeague = newLeague !== undefined;
	const draft = useSettingsDraft(initialSettings);
	const context = useContextSettings(newLeague);
	const filters = useSettingsFilters();
	const view = useVisibleSettings(draft, filters, context, isNewLeague);
	const { value: playoffTeams } = useNumPlayoffTeams(
		draft.state,
		initialSettings.confs,
	);
	useReportDirty(view.unsaved > 0, props.onDirtyChange);

	return {
		draft,
		filters,
		view,
		playoffTeams,
		isNewLeague,
		saveText: newLeague?.saveText ?? copy.settings.save,
		toggleGodMode: useGodMode(draft, initialSettings),
		...useSettingsActions({ draft, initialSettings, context }, props),
	};
};

export type SettingsPageModel = ReturnType<typeof useSettingsPage>;
