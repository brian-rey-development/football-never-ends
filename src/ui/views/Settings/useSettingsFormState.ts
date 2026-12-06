import { type ChangeEvent, useState } from "react";
import { getField } from "../../../common/utils.ts";
import type { Settings } from "../../../common/settingsTypes.ts";
import gameSimPresets from "./gameSimPresets.ts";
import { settings } from "./settings.tsx";
import { encodeDecodeFunctions } from "./encodeDecode.ts";
import {
	SPECIAL_STATE_ALL,
	SPECIAL_STATE_BOOLEANS,
	SPECIAL_STATE_OTHERS,
	type FieldType,
	type Key,
	type State,
} from "./types.ts";

const useSettingsFormState = ({
	initialSettings,
	onUpdateExtra,
}: {
	initialSettings: Settings;
	onUpdateExtra?: () => void;
}) => {
	const [gameSimPreset, setGameSimPresetRaw] = useState("default");

	const [state, setStateRaw] = useState<State>(() => {
		const initialState: Partial<State> = {};
		for (const setting of settings) {
			const { key, type, values } = setting;

			if (SPECIAL_STATE_ALL.some((specialKey) => specialKey === key)) {
				continue;
			}

			const value = initialSettings[key];

			const defaults = encodeDecodeFunctions[type];
			// The setting's type decides which stringify applies, and its value is of that type
			const stringify = (setting.stringify ??
				("stringify" in defaults ? defaults.stringify : undefined)) as
				| ((value: unknown, values?: unknown) => string)
				| undefined;

			Object.assign(initialState, {
				[key]: stringify ? stringify(value, values) : value,
			});
		}

		for (const key of [...SPECIAL_STATE_BOOLEANS, ...SPECIAL_STATE_OTHERS]) {
			Object.assign(initialState, { [key]: initialSettings[key] });
		}

		return initialState as State; // Every key is filled by the loops above
	});
	const godMode = !!state.godMode;

	const setState = (arg: Parameters<typeof setStateRaw>[0]) => {
		setStateRaw(arg);
		onUpdateExtra?.();
	};

	const handleChange =
		(name: Key, type: FieldType) =>
		(event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
			let value: string;
			if (type === "bool") {
				value = String(
					event.target instanceof HTMLInputElement && event.target.checked,
				);
			} else if (type === "floatValuesOrCustom") {
				if (event.target.value === "custom") {
					const raw = state[name];
					if (typeof raw !== "string") {
						throw new Error("Invalid value");
					}

					value = JSON.stringify([true, JSON.parse(raw)[1]]);
				} else {
					value = JSON.stringify([false, event.target.value]);
				}
			} else {
				value = event.target.value;
			}

			setState((prevState) => ({
				...prevState,
				[name]: value,
			}));

			if (gameSimPresets && Object.keys(gameSimPresets[2020]).includes(name)) {
				setGameSimPresetRaw("default");
			}
		};

	const handleChangeRaw =
		<Name extends Key>(name: Name) =>
		(value: State[Name]) => {
			setState((prevState) => ({
				...prevState,
				[name]: value,
			}));
		};

	const setGameSimPreset = (newPreset: string) => {
		const presets = getField(gameSimPresets ?? {}, newPreset) as
			| Record<string, unknown>
			| undefined;
		if (!presets) {
			return;
		}

		const presetsString: Record<string, string> = {};
		for (const [key, value] of Object.entries(presets)) {
			presetsString[key] = String(value);
		}

		setState((prevState) => ({
			...prevState,
			...presetsString,
		}));
		setGameSimPresetRaw(newPreset);
	};

	return {
		godMode,
		handleChange,
		handleChangeRaw,
		state,
		setState,
		gameSimPreset,
		setGameSimPreset,
	};
};

export default useSettingsFormState;
