import { useState } from "react";
import type { View } from "@fne/contract";
import type { Settings } from "../../../common/settingsTypes.ts";
import type { GameAttributesLeague } from "../../../common/types/gameAttributes.ts";
import { copy } from "../../copy.ts";
import { useBlocker } from "../../hooks/useBlocker.ts";
import { helpers } from "../../util/helpers.ts";
import { showNotification } from "../../util/showNotification.ts";
import { getSettingsShown } from "../Settings/getSettingsShown.ts";
import { settings } from "../Settings/settings.tsx";
import type { Key } from "../Settings/types.ts";
import {
	removeSettingsEqualToDefault,
	removeUnknownSettings,
	saveDefaultSettings,
} from "./defaults.ts";

type Props = View<"defaultNewLeagueSettings">;

const keysOf = (overrides: Props["overrides"]): Key[] =>
	overrides ? getSettingsShown(helpers.keys(overrides)) : [];

const isOffered = (setting: (typeof settings)[number], shown: Key[]) =>
	!setting.hidden &&
	!shown.includes(setting.key) &&
	(!setting.showOnlyIf ||
		setting.showOnlyIf({ hasPlayers: true, newLeague: true }));

export const useDefaultSettingsState = ({
	defaultSettings,
	overrides,
}: Props) => {
	const [importError, setImportError] = useState<string | undefined>();
	const [overridesLocal, setOverridesLocal] = useState(overrides);
	const [importCount, setImportCount] = useState(0);
	const [shown, setShown] = useState<Key[]>(() => keysOf(overrides));
	const { dirty, setDirty } = useBlocker();

	const touch = () => {
		setImportError(undefined);
		setDirty(true);
	};

	const addKeys = (keys: Key[]) => {
		touch();
		setShown((current) => Array.from(new Set([...current, ...keys])));
	};

	const importSettings = (imported: Partial<GameAttributesLeague>) => {
		touch();
		const next = removeSettingsEqualToDefault(
			removeUnknownSettings(imported),
			defaultSettings,
		);
		setOverridesLocal(next);
		setShown(keysOf(next));
		setImportCount((count) => count + 1);
	};

	const save = async (saved: Settings) => {
		await saveDefaultSettings(saved, defaultSettings);
		setDirty(false);
		showNotification({
			type: "success",
			text: copy.defaultNewLeagueSettings.updated,
		});
	};

	return {
		dirty,
		setDirty,
		importError,
		setImportError,
		importCount,
		initialSettings: { ...defaultSettings, ...overridesLocal },
		shown,
		offered: settings.filter((setting) => isOffered(setting, shown)),
		addKeys,
		importSettings,
		save,
		clear: () => {
			touch();
			setShown([]);
		},
		remove: (key: Key) => {
			touch();
			setShown((current) => current.filter((other) => other !== key));
		},
	};
};

export type DefaultSettingsState = ReturnType<typeof useDefaultSettingsState>;
