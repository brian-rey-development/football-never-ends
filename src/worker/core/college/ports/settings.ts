import { defaultGameAttributes } from "../../../../common/defaultGameAttributes.ts";
import type { GameAttributesLeague } from "../../../../common/types/gameAttributes.ts";

type SettingKey = keyof GameAttributesLeague;

const COLLEGE_PACE = 1.13;

// Rules and tuning the football engine reads from the global settings. College football plays with the defaults, whatever the user did to the pro rules in God Mode.
const DEFAULTED = [
	"quarterLength",
	"numPeriods",
	"footballOvertime",
	"footballOvertimePlayoffs",
	"overtimeLength",
	"overtimeLengthPlayoffs",
	"shootoutRounds",
	"shootoutRoundsPlayoffs",
	"twoPointConversions",
	"scrimmageTouchbackKickoff",
	"homeCourtAdvantage",
	"passFactor",
	"passYdsFactor",
	"rushYdsFactor",
	"completionFactor",
	"scrambleFactor",
	"sackFactor",
	"intFactor",
	"fumbleFactor",
	"foulRateFactor",
	"fgAccuracyFactor",
	"fourthDownFactor",
	"onsideFactor",
	"onsideRecoveryFactor",
] as const satisfies readonly SettingKey[];

// The league id only seeds the drawn fourth down tendency of a team, which a program's scheme replaces
/** @internal the settings scan test reads it */
export const LEFT_TO_THE_LEAGUE: readonly SettingKey[] = ["lid"];

type WithHistory = { start: number; value: unknown }[];

// A default that changed over the years is stored as a list of values with the season each began
const hasHistory = (value: unknown): value is WithHistory =>
	Array.isArray(value) &&
	value.length > 0 &&
	value.every((entry) => typeof entry === "object" && "start" in entry);

const defaultOf = (key: SettingKey): unknown => {
	const value: unknown = defaultGameAttributes[key];
	return hasHistory(value) ? value.at(-1)!.value : value;
};

export const COLLEGE_SETTINGS: Partial<Record<SettingKey, unknown>> = {
	...Object.fromEntries(DEFAULTED.map((key) => [key, defaultOf(key)])),
	pace: COLLEGE_PACE,
	// A college game is played until somebody wins
	maxOvertimes: null,
	maxOvertimesPlayoffs: null,
};
