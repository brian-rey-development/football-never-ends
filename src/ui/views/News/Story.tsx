import { Fragment } from "react";
import { Cluster, Divider, Stack, TeamMark, Text, type Column } from "@fne/ui";
import { Rich } from "../../components/Rich.tsx";
import { SafeHtml } from "../../components/SafeHtml.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { playerUrl, teamUrl } from "../../util/links.ts";
import { TradeLede, TradeSheet } from "./Trade.tsx";
import {
	dekOf,
	gameOf,
	groupHeadline,
	headlineOf,
	subjectTid,
	threadKey,
} from "./coverage.ts";
import {
	kindOf,
	teamsIn,
	type Item,
	type Story,
	type WireTeam,
} from "./model.ts";

const W = copy.news.wire;

export type Ctx = { teams: WireTeam[]; events: Story[] };

const markOf = (t: WireTeam) => ({ ...t, color: t.colors[0] });

const first = (item: Item) => item.stories[0]!;

const teamOf = (item: Item, ctx: Ctx) => {
	if (teamsIn(item).size > 1) {
		return undefined;
	}
	const tid = subjectTid(first(item));
	return tid === undefined ? undefined : ctx.teams[tid];
};

// Earlier events of the same player's storyline, so a recovery knows the injury came first
const earlierOf = (story: Story, events: Story[]) => {
	const key = threadKey(story);
	return events.filter((e) => e.eid < story.eid && threadKey(e) === key);
};

const kindLabel = (item: Item) => {
	const story = first(item);
	if (story.type === "playerFeat") {
		return W.kinds.game;
	}
	if (kindOf(story)?.category === "injury") {
		return W.kinds.injuryReport;
	}
	return kindOf(story)?.text ?? copy.news.fallbackKind;
};

const isInjury = (item: Item) => kindOf(first(item))?.category === "injury";

// Kind and team over the headline, the team's name opening its page
const Kicker = ({
	item,
	ctx,
	long,
}: {
	item: Item;
	ctx: Ctx;
	long?: boolean;
}) => {
	const team = teamOf(item, ctx);
	const tid = team ? subjectTid(first(item)) : undefined;
	return (
		<Cluster gap="sm">
			<Text tone={isInjury(item) ? "alert" : "sub"}>{kindLabel(item)}</Text>
			{team && tid !== undefined ? (
				<a href={teamUrl("roster", tid, first(item).season)}>
					{long ? team.name : team.abbrev}
				</a>
			) : null}
		</Cluster>
	);
};

// A headline opens what the story is about: the box score of a game, the terms of a trade, the roster of a team, otherwise the player
const hrefOf = (item: Item) => {
	const story = first(item);
	if (teamsIn(item).size > 1) {
		return helpers.leagueUrl(["injuries"]);
	}
	if (item.stories.length > 1) {
		return story.tid === undefined
			? undefined
			: teamUrl("roster", story.tid, story.season);
	}
	if (story.type === "trade") {
		return helpers.leagueUrl(["trade_summary", story.eid]);
	}
	const game = gameOf(story);
	if (game) {
		return game.href;
	}
	const pid = story.pids?.[0];
	return pid === undefined ? undefined : playerUrl(pid);
};

const headlineText = (item: Item, ctx: Ctx) =>
	item.stories.length > 1
		? groupHeadline(item, ctx.teams)
		: headlineOf(first(item), ctx.teams, earlierOf(first(item), ctx.events));

const Headline = ({ item, ctx }: { item: Item; ctx: Ctx }) => {
	const text = headlineText(item, ctx);
	if (text === undefined) {
		return (
			<strong>
				<SafeHtml dirty={first(item).text} />
			</strong>
		);
	}
	const href = hrefOf(item);
	return (
		<strong>{href === undefined ? text : <a href={href}>{text}</a>}</strong>
	);
};

const contractText = (story: Story) => {
	const c = story.wire?.contract;
	return c
		? fill(W.contract, {
				amount: helpers.formatCurrency(c.amount / 1000, "M"),
				exp: c.exp,
			})
		: undefined;
};

const NAMES_SHOWN = 4;

// A long group names its first few players and counts the rest
const namesText = (stories: Story[]) => {
	const names = stories
		.slice(0, NAMES_SHOWN)
		.map((s) => s.p?.name)
		.join(", ");
	const others = stories.length - NAMES_SHOWN;
	return others > 0 ? fill(W.andMore, { names, count: others }) : names;
};

// The line under a headline: who a group names, how long an injury lasts, a game's final, a contract's terms
const dekText = (item: Item, ctx: Ctx) => {
	if (item.stories.length > 1) {
		return namesText(item.stories);
	}
	const story = first(item);
	return dekOf(story, ctx.teams) ?? contractText(story);
};

const Dek = ({ item, ctx }: { item: Item; ctx: Ctx }) => {
	const text = dekText(item, ctx);
	return text ? (
		<Text tone="sub" as="p">
			<Rich template={text} values={{}} />
		</Text>
	) : null;
};

const isTrade = (item: Item) =>
	item.stories.length === 1 && first(item).wire?.trade !== undefined;

// A trade says who got whom in a sentence, and the lead also lays out each side's haul
const Body = ({
	item,
	ctx,
	sheet,
}: {
	item: Item;
	ctx: Ctx;
	sheet?: boolean;
}) =>
	isTrade(item) ? (
		<>
			<TradeLede story={first(item)} teams={ctx.teams} />
			{sheet ? <TradeSheet story={first(item)} teams={ctx.teams} /> : null}
		</>
	) : (
		<Dek item={item} ctx={ctx} />
	);

type StoryProps = { item: Item; ctx: Ctx; sheet?: boolean; long?: boolean };

const StoryBlock = ({ item, ctx, sheet, long }: StoryProps) => (
	<Stack gap="xs">
		<Kicker item={item} ctx={ctx} long={long} />
		<Headline item={item} ctx={ctx} />
		<Body item={item} ctx={ctx} sheet={sheet} />
	</Stack>
);

// The lead lays out each side of a trade, the stories after it are one block each under a hairline
export const StoryList = ({
	items,
	ctx,
	lead,
}: {
	items: Item[];
	ctx: Ctx;
	lead?: boolean;
}) => (
	<Stack gap="md">
		{items.map((item, i) => (
			<Fragment key={item.key}>
				{i > 0 ? <Divider /> : null}
				<StoryBlock item={item} ctx={ctx} sheet={lead && i === 0} long={lead} />
			</Fragment>
		))}
	</Stack>
);

const markCell = (ctx: Ctx) => (item: Item) => {
	const team = teamOf(item, ctx);
	return team ? <TeamMark team={markOf(team)} size="md" /> : null;
};

// The wire: the team's logo, the kind, the headline and the line that says what happened
export const wireColumns = (ctx: Ctx): Column<Item>[] => [
	{
		key: "team",
		label: W.desk.columns.team,
		align: "left",
		cell: markCell(ctx),
	},
	{
		key: "kind",
		label: W.desk.columns.kind,
		align: "left",
		cell: kindLabel,
	},
	{
		key: "story",
		label: W.desk.columns.story,
		align: "left",
		fill: true,
		wrap: true,
		cell: (item) => (
			<Stack gap="xs">
				<Headline item={item} ctx={ctx} />
				<Body item={item} ctx={ctx} />
			</Stack>
		),
	},
];
