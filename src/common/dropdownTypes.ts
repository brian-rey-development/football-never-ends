type ResponsiveOption = {
	minWidth: number;
	text: string;
};

export type DropdownLabel = string | ResponsiveOption[];

export type DropdownOption = {
	key: number | string;
	label: DropdownLabel;
};
