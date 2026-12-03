type ResponsiveOption = {
	minWidth: number;
	text: string;
};

export type DropdownLabel = string | ResponsiveOption[];

export type DropdownOption = {
	key: number | string;
	label: DropdownLabel;

	// What goes in the URL when this option is selected, if it's different than key. Team options have the tid as their key and `${abbrev}_${tid}` in the URL.
	urlPart?: string;
};

export type TeamsSource = {
	type: "teams";
	all?: boolean;
	remainingPlayoffTeams?: boolean;
	watch?: boolean;
	yourTeams?: boolean;
};

export type SeasonsSource = {
	type: "seasons";
	current?: boolean;
	career?: boolean;
	all?: boolean;

	// Include seasons before startingSeason that have draft classes, and exclude the current season until its draft happens
	pastDrafts?: boolean;

	// Exclude the current season until the playoffs end
	completedOnly?: boolean;
};

type UpcomingSeasonsSource = {
	type: "upcomingSeasons";
};

// Options that depend on the current league state, so they can't be a static list
export type DynamicDropdownSource =
	| TeamsSource
	| SeasonsSource
	| UpcomingSeasonsSource;

export type DropdownOptionsSource = DropdownOption[] | DynamicDropdownSource;

export type DropdownButtons = "forward" | "reverse";

export type TitleBarDropdownField<Key extends string = string> = {
	key: Key;
	options: DropdownOptionsSource;
	value: number | string;

	// Next/previous buttons next to the dropdown. Teams default to "forward", seasons default to "reverse" because they are listed newest first, and anything else defaults to no buttons.
	buttons?: DropdownButtons;
};

export type TitleBarDropdown = {
	fields: TitleBarDropdownField[];

	// Receives the URL part for each field, keyed by field key, with the newly selected value for the field that changed
	getUrl: (values: Record<string, number | string>) => string;
};
