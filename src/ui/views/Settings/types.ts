import type { Settings } from "../../../common/settingsTypes.ts";
import type { ChangeEvent, CSSProperties, ReactNode } from "react";
import type {
	GameAttributesLeague,
	InjuriesSetting,
	TragicDeaths,
} from "../../../common/types/gameAttributes.ts";
import type {
	JerseyNumbers,
	PlayerBioInfo,
} from "../../../common/types/player.ts";

// godMode and godModeInPast have their own controls, confs and numActiveTeams are only used to validate other settings
export type Key = Exclude<
	keyof Settings,
	"godMode" | "godModeInPast" | "confs" | "numActiveTeams"
>;

export type Category =
	| "New League"
	| "General"
	| "Schedule"
	| "Standings"
	| "Playoffs"
	| "Teams"
	| "Draft"
	| "Finances"
	| "All-Star"
	| "Inflation"
	| "Contracts"
	| "Rookie Contracts"
	| "Events"
	| "Team Movement"
	| "Injuries"
	| "Game Simulation"
	| "Tendencies"
	| "Challenge Modes"
	| "Game Modes"
	| "Players"
	| "UI";

export type FieldType =
	| "bool"
	| "float"
	| "float1000"
	| "floatOrNull"
	| "int"
	| "intOrNull"
	| "jsonString"
	| "string"
	| "rangePercent"
	| "floatValuesOrCustom"
	| "custom";

export type Decoration = "currency" | "percent";

export type Values = {
	key: string;
	value: string;
}[];

type GodModeRequired = "always" | "existingLeagueOnly" | undefined;

export type CustomForm = (props: {
	disabled: boolean;
	godModeRequired: GodModeRequired;
	handleChange: HandleChange;
	handleChangeRaw: HandleChangeRaw;
	id: string;
	inputStyle: CSSProperties;
	state: State;
}) => ReactNode;

export type Setting = {
	category: Category;
	key: Key;
	name: string;
	godModeRequired?: GodModeRequired;
	type: FieldType;
	decoration?: Decoration;
	values?: Values;
	parse?: (value: never) => unknown;
	stringify?: (value: never) => unknown;
	// The form hands a validator the parsed value of its own setting. A section types it by the setting's key (see SettingBody), which the method syntax accepts here
	validator?(
		value: unknown,
		output: Settings,
		initialSettings: Settings,
	): void | Promise<void>;

	// Other settings that the validator depends on. If any of these are displayed in the form, the validator runs even if this setting is not displayed in the form, like when a scheduled event only changes some settings.
	validateWith?: Key[];

	// For form fields that render one box for two keys, put any of the associated hidden keys here.
	partners?: Key[];

	// showOnlyIf is for hiding form elements that only make sense in some situations (like when creating a new league). hidden is for a setting where we're merging it with some other setting in the UI (probably with customForm) but still want to track it here so it gets updated properly.
	showOnlyIf?: (params: {
		hasPlayers?: boolean;
		newLeague?: boolean;
	}) => boolean | undefined;
	customForm?: CustomForm;
	hidden?: true;
	maxWidth?: true;

	// Short, one line, shown by default
	description?: ReactNode;

	// Longer than one line, hidden by default
	descriptionLong?: ReactNode;
};

// A section table row has no text. Its name, descriptions and option labels come from copy.settings.items under its key
export type SettingSpec = Omit<Setting, "name" | "customForm"> & {
	// Option keys in display order, labelled by copy.settings.items[key].values
	options?: readonly string[];
	// Link targets by the placeholder their text names in the copy
	links?: Readonly<Record<string, string>>;
};

export type SettingDef = Setting;

export const SPECIAL_STATE_OTHERS = [
	"injuries",
	"tragicDeaths",
	"playerBioInfo",
	"jerseyNumbers",
] as const;
export const SPECIAL_STATE_BOOLEANS = ["godMode", "godModeInPast"] as const;
export const SPECIAL_STATE_ALL = [
	...SPECIAL_STATE_BOOLEANS,
	...SPECIAL_STATE_OTHERS,
];
type SpecialStateBoolean = (typeof SPECIAL_STATE_BOOLEANS)[number];
type SpecialStateAll = (typeof SPECIAL_STATE_ALL)[number];

export type State = Record<
	Exclude<Key, SpecialStateAll | "saveOldBoxScores">,
	string
> &
	Record<SpecialStateBoolean, boolean> & {
		injuries: InjuriesSetting;
		tragicDeaths: TragicDeaths;
		playerBioInfo: PlayerBioInfo | undefined;
		jerseyNumbers: JerseyNumbers | undefined;
		saveOldBoxScores: Omit<
			GameAttributesLeague["saveOldBoxScores"],
			"pastSeasons"
		> & {
			pastSeasons: string;
		};
	};

export type HandleChange = (
	name: Key,
	type: FieldType,
) => (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;

export type HandleChangeRaw = <Name extends Key>(
	name: Name,
) => (value: State[Name]) => void;
