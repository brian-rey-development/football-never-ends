import { useMemo, useState } from "react";
import type { Settings } from "../../../common/settingsTypes.ts";
import type { Key } from "./types.ts";
import useSettingsFormState from "./useSettingsFormState.ts";
import { changedKeys, resetKeys } from "./model.ts";

// The settings form state plus what the user has changed since the page opened or was last saved
export const useSettingsDraft = (initialSettings: Settings) => {
	const form = useSettingsFormState({ initialSettings });
	const [initial, setInitial] = useState(() => form.state);
	const changed = useMemo(
		() => changedKeys(form.state, initial),
		[form.state, initial],
	);
	const reset = (keys: readonly Key[]) =>
		form.setState((previous) => resetKeys(previous, initial, keys));
	const discard = () => form.setState(initial);
	const markSaved = () => setInitial(form.state);

	return { ...form, changed, reset, discard, markSaved };
};

export type SettingsDraft = ReturnType<typeof useSettingsDraft>;
