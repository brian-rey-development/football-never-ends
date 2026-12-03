import type { Settings } from "../../../common/settingsTypes.ts";
import { confirm } from "../../util/confirm.tsx";
import type { State } from "./SettingsForm.tsx";

type Args = {
	state: State;
	setState: (update: (previous: State) => State) => void;
	initialSettings: Settings;
	confirmText: string;
	okText: string;
};

const isFirstGodMode = (state: State, initialSettings: Settings) =>
	!state.godMode && !state.godModeInPast && !initialSettings.godModeInPast;

const flipGodMode = (previous: State): State =>
	previous.godMode
		? { ...previous, godMode: false }
		: { ...previous, godMode: true, godModeInPast: true };

// Turns God mode on or off. The first time a league ever uses it, the user must confirm that achievements are lost
export const useGodModeToggle = (args: Args) => async () => {
	const { state, initialSettings, confirmText, okText } = args;
	const needsConfirm = isFirstGodMode(state, initialSettings);
	if (needsConfirm && !(await confirm(confirmText, { okText }))) {
		return;
	}

	args.setState(flipGodMode);
};
