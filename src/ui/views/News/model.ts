import { categories, types } from "../../../common/transactionInfo.ts";
import type { View } from "@fne/contract";

export type NewsView = View<"news">;
export type Story = NewsView["events"][number];
export type Category = keyof typeof categories;
export type Level = NewsView["level"];
export type WireTeam = NewsView["teams"][number];

export type Section = "top" | "team" | "league" | "transactions" | "college";

export const SECTIONS: Section[] = [
	"top",
	"team",
	"league",
	"transactions",
	"college",
];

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

const inSection = (story: Story, section: Section) =>
	section !== "transactions" || kindOf(story)?.category === "transaction";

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

export const filterStories = (
	view: NewsView,
	section: Section,
	query: string,
) => {
	const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
	return view.events.filter(
		(story) =>
			!HIDDEN.has(story.type) &&
			inSection(story, section) &&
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

const FRONT_POOL = 16;
const HEADLINES = 5;
// A story loses half its pull on the front page once this many newer stories have come in
const HALF_LIFE = 4;

const itemScore = (item: Item) =>
	Math.max(...item.stories.map((story) => story.score ?? 0));

// Recoveries are routine, so they stay on the wire and off the front page
const OFF_FRONT = new Set<Story["type"]>(["healed"]);

const poolOf = (items: Item[]) =>
	items
		.slice(0, FRONT_POOL)
		.filter((item) => !OFF_FRONT.has(item.stories[0]!.type));

// The wire runs newest first, so a story's place in it is its age. A big story leads while it is fresh, and newer news takes over as it ages, so a trade does not hold the front page for a month
const byPull = (pool: Item[]) => {
	const pull = (item: Item, age: number) =>
		itemScore(item) / (1 + age / HALF_LIFE);
	return pool
		.map((item, age) => ({ item, pull: pull(item, age) }))
		.toSorted((a, b) => b.pull - a.pull)
		.map(({ item }) => item);
};

// The two strongest of the newest stories lead and the next newest run down the side, so the front page changes with the week
export const frontPage = (items: Item[]) => {
	const pool = poolOf(items);
	const [lead, second] = byPull(pool);
	const headlines = pool
		.filter((item) => item !== lead && item !== second)
		.slice(0, HEADLINES);
	const front = [lead, second, ...headlines].filter(
		(item) => item !== undefined,
	);
	return {
		lead,
		second,
		headlines,
		rest: items.filter((item) => !front.includes(item)),
	};
};
