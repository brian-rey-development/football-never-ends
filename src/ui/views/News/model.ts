import { categories, types } from "../../../common/transactionInfo.ts";
import type { View } from "@fne/contract";

export type NewsView = View<"news">;
export type Story = NewsView["events"][number];
export type Category = keyof typeof categories;
export type Level = NewsView["level"];
export type WireTeam = NewsView["teams"][number];

export const kindOf = (story: Pick<Story, "type">) => types[story.type];

// The same move for several players of one team on one day reads as one story, as a newspaper would print it
const GROUPED = new Set<Story["type"]>([
	"healed",
	"injured",
	"freeAgent",
	"reSigned",
	"release",
]);

export type Item = { key: string; stories: Story[] };

// A day of recoveries or of minor injuries is one league-wide report, since one per team floods the wire; other moves group per team
const groupKey = (story: Story) => {
	if (story.type === "healed") {
		return story.type;
	}
	if (story.type === "injured" && (story.score ?? 0) === 0) {
		return "injured:minor";
	}
	return GROUPED.has(story.type) && story.tid !== undefined
		? `${story.type}:${story.tid}`
		: undefined;
};

export const teamsIn = (item: Item) =>
	new Set(item.stories.map((story) => story.tid));

// Events of one day are logged together, so a run of one type is one day of it, and within the run each team's events become one item
export const groupStories = (stories: Story[]): Item[] => {
	const items: Item[] = [];
	let open = new Map<string, Item>();
	let runType: Story["type"] | undefined;
	for (const story of stories) {
		if (story.type !== runType) {
			open = new Map();
			runType = story.type;
		}
		const key = groupKey(story);
		const item = key === undefined ? undefined : open.get(key);
		if (item) {
			item.stories.push(story);
			continue;
		}
		const created = { key: `story:${story.eid}`, stories: [story] };
		items.push(created);
		if (key !== undefined) {
			open.set(key, created);
		}
	}
	return items;
};

// League housekeeping such as the welcome note is not news
const HIDDEN = new Set<Story["type"]>(["newLeague"]);

const searchText = (story: Story, teams: WireTeam[]) =>
	[
		story.text.replace(/<[^>]*>/g, ""),
		story.p?.name,
		kindOf(story)?.text,
		...(story.tids ?? []).map((tid) => {
			const t = teams[tid];
			return t ? `${t.abbrev} ${t.region} ${t.name}` : "";
		}),
	]
		.join(" ")
		.toLowerCase();

export const filterStories = (view: NewsView, query: string) => {
	const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
	return view.events.filter(
		(story) =>
			!HIDDEN.has(story.type) &&
			terms.every((term) => searchText(story, view.teams).includes(term)),
	);
};

export type KindFilter = Category | "all";

// The kinds of news present, in the order the wire's filter lists them
export const kindsIn = (items: Item[]) =>
	(Object.keys(categories) as Category[]).filter((category) =>
		items.some((item) => kindOf(item.stories[0]!)?.category === category),
	);

export const byKind = (items: Item[], kind: KindFilter) =>
	kind === "all"
		? items
		: items.filter((item) => kindOf(item.stories[0]!)?.category === kind);
