import fastDeepEqual from "fast-deep-equal";
import type { Settings } from "../../../common/settingsTypes.ts";
import { helpers } from "../../util/helpers.ts";
import { settings } from "./settings.tsx";
import {
	encodeDecodeFunctions,
	SPECIAL_STATE_BOOLEANS,
	type State,
} from "./SettingsForm.tsx";
import type { SettingDef } from "./types.ts";

type BuildArgs = {
	state: State;
	filteredSettings: SettingDef[];
	validatedSettings: SettingDef[];
	initialSettings: Settings;
	defaultNewLeagueSettings?: boolean;
	onlyValidateChanged?: boolean;
};

const parseSettingValue = (setting: SettingDef, value: unknown) => {
	const codec: { parse?: (value: string) => unknown } =
		encodeDecodeFunctions[setting.type];

	// A setting's own parse receives the raw state value, a string for plain inputs and an object for custom editors, so its declared string signature is narrower than what it is called with
	const parse = (setting.parse ?? codec.parse) as
		| ((value: unknown) => unknown)
		| undefined;
	return parse ? parse(value) : value;
};

const withPartners = (primary: SettingDef) => [
	primary,
	...(primary.partners ?? []).flatMap((partner) => {
		const option = settings.find((setting) => setting.key === partner);
		return option ? [option] : [];
	}),
];

const parseState = (state: State, filteredSettings: SettingDef[]) => {
	const output: Record<string, unknown> = {};
	for (const option of filteredSettings.flatMap(withPartners)) {
		try {
			output[option.key] = parseSettingValue(option, state[option.key]);
		} catch (error) {
			throw new Error(`${option.name}: ${error.message}`);
		}
	}

	for (const key of SPECIAL_STATE_BOOLEANS) {
		output[key] = state[key];
	}

	// Every key was parsed by its own setting above, so the record has the shape of Settings
	return output as Settings;
};

const settingsToValidate = (
	validatedSettings: SettingDef[],
	output: Settings,
	initialSettings: Settings,
) => {
	// Don't block on problems the user didn't cause, like the league file having settings that don't fit its teams
	const changedKeys = new Set(
		helpers
			.keys(output)
			.filter((key) => !fastDeepEqual(output[key], initialSettings[key])),
	);
	return validatedSettings.filter(
		(setting) =>
			changedKeys.has(setting.key) ||
			setting.validateWith?.some((key) => changedKeys.has(key)),
	);
};

const validateAll = async (
	toValidate: SettingDef[],
	totalOutput: Settings,
	initialSettings: Settings,
) => {
	for (const { key, name, validator } of toValidate) {
		try {
			await validator?.(totalOutput[key], totalOutput, initialSettings);
		} catch (error) {
			throw new Error(`${name}: ${error.message}`);
		}
	}
};

const toValidateFor = (args: BuildArgs, output: Settings) =>
	args.onlyValidateChanged
		? settingsToValidate(args.validatedSettings, output, args.initialSettings)
		: args.validatedSettings;

// Parses the form state into settings and runs every validator, throwing "{name}: {message}" for the first setting that fails
export const buildSettings = async (args: BuildArgs): Promise<Settings> => {
	const { initialSettings } = args;
	const output = parseState(args.state, args.filteredSettings);

	// DefaultNewLeagueSettings only outputs a subset of settings, so initialSettings fills the rest
	const total = args.defaultNewLeagueSettings
		? { ...initialSettings, ...output }
		: output;

	// Validation runs last so all values are available, against total for settings only validated due to validateWith
	await validateAll(toValidateFor(args, output), total, initialSettings);
	return output;
};
