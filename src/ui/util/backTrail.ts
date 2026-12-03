const STORAGE_KEY = "backTrail";
const MAX_ENTRIES = 50;

export type TrailPage = { path: string; title: string };

type Trail = Record<string, TrailPage>;

const historyIndex = () => {
	const index = (window.history.state as { index?: unknown } | null)?.index;
	return typeof index === "number" ? index : undefined;
};

const isPage = (value: unknown): value is TrailPage =>
	typeof value === "object" &&
	value !== null &&
	"path" in value &&
	"title" in value &&
	typeof value.path === "string" &&
	typeof value.title === "string";

const parseTrail = (raw: string): Trail => {
	const parsed: unknown = JSON.parse(raw);
	if (typeof parsed !== "object" || parsed === null) {
		return {};
	}
	return Object.fromEntries(
		Object.entries(parsed).filter((entry): entry is [string, TrailPage] =>
			isPage(entry[1]),
		),
	);
};

const readTrail = (): Trail => {
	try {
		return parseTrail(sessionStorage.getItem(STORAGE_KEY) ?? "{}");
	} catch {
		return {};
	}
};

const pruned = (trail: Trail, index: number): Trail =>
	Object.fromEntries(
		Object.entries(trail).filter(
			([key]) => Math.abs(Number(key) - index) < MAX_ENTRIES,
		),
	);

// Keyed by the router's history index, so the entry before this one is exactly where the browser's back button goes, and it survives a reload of the tab
export const rememberPage = (title: string) => {
	const index = historyIndex();
	if (index === undefined) {
		return;
	}
	const path = location.pathname + location.search;
	const trail = { ...pruned(readTrail(), index), [index]: { path, title } };
	try {
		sessionStorage.setItem(STORAGE_KEY, JSON.stringify(trail));
	} catch {
		// Storage can be full or blocked, and then the page just has no back link
	}
};

// Which history entry and URL the page is on, to tell apart two visits to one view
export const trailEntry = () =>
	`${historyIndex()}:${location.pathname}${location.search}`;

export const previousPage = (): TrailPage | undefined => {
	const index = historyIndex();
	return index === undefined ? undefined : readTrail()[index - 1];
};
