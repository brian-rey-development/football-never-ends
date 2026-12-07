export type UiStrings = {
	loading: string;
	grade: { label: string };
	bracket: { champion: string };
	dialog: { close: string };
	controls: { decrease: string; increase: string };
	countStrip: { summary: string };
	filters: string;
	board: { at: string };
	pregame: {
		at: string;
		comparison: string;
		injuries: string;
		out: string;
		outOne: string;
		outMany: string;
		none: string;
	};
	pager: {
		label: string;
		previous: string;
		next: string;
		page: string;
		range: string;
		atFirst: string;
		atLast: string;
	};
	table: {
		order: string;
		columns: string;
		columnsLabel: string;
		check: string;
		checkAll: string;
		actions: string;
	};
	button: { busy: string };
	undo: { undo: string; undone: string; failed: string };
	metric: { rank: string; vsAverage: string; atAverage: string };
	tip: { about: string };
	format: { evenLine: string };
	scoreStrip: {
		back: string;
		forward: string;
		atStart: string;
		atEnd: string;
	};
	scatter: { dotMenu: string; dotName: string };
	distribution: { median: string };
};

const PLACEHOLDER = /{{(\w+)}}/g;

// A placeholder with no value stays visible, so a missing argument shows up on screen instead of reading as an empty string
export const fill = (
	template: string,
	values: Record<string, string | number>,
) =>
	template.replace(PLACEHOLDER, (match, name: string) =>
		name in values ? String(values[name]) : match,
	);

let strings: UiStrings | undefined;
let guards = true;
let navigate: ((href: string) => void) | undefined;

// The app owns every word on screen, so it hands the library its strings once before anything renders
export const configureUiStrings = (next: UiStrings) => {
	strings = next;
};

export const configureUiNavigation = (next: (href: string) => void) => {
	navigate = next;
};

// Layout mistakes such as a card inside a card throw while developing, and a production build turns the check off
export const configureUiGuards = (enabled: boolean) => {
	guards = enabled;
};

export const uiGuardsEnabled = () => guards;

export const uiStrings = (): UiStrings => {
	if (!strings) {
		throw new Error(
			"configureUiStrings must run before a @fne/ui component renders",
		);
	}
	return strings;
};

export const uiNavigate = (href: string) => {
	if (!navigate) {
		throw new Error(
			"configureUiNavigation must run before a @fne/ui link is followed",
		);
	}
	navigate(href);
};
