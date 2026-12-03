import { Fragment, type ReactNode } from "react";
import { TeamMark } from "@fne/ui";
import { Rich } from "../../components/Rich.tsx";
import { copy, fill } from "../../copy.ts";
import { playerUrl } from "../../util/links.ts";
import { choose, seedOf, subjectTid } from "./coverage.ts";
import type { Story, WireTeam } from "./model.ts";

const T = copy.news.wire.trade;

type Side = NonNullable<NonNullable<Story["wire"]>["trade"]>[number];
type Asset = Side["assets"][number];
type Pick = Extract<Asset, { round: number }>;

const roundWord = (round: number) =>
	T.rounds[round - 1] ?? fill(T.roundFallback, { round });

const nick = (teams: WireTeam[], tid: number) => teams[tid]?.name ?? "";

const PlayerName = ({ asset }: { asset: Extract<Asset, { pid: number }> }) => (
	<Rich
		template={asset.pos ? T.player : "**{{name}}**"}
		values={{
			pos: asset.pos,
			name: <a href={playerUrl(asset.pid)}>{asset.name}</a>,
		}}
	/>
);

const pickValues = (pick: Pick, teams: WireTeam[]) => ({
	season: pick.season,
	round: roundWord(pick.round),
	team: nick(teams, pick.originalTid),
});

// A pick reads "a 2027 second-round pick", and one the sender got from a third team says whose it was
const PickName = ({
	pick,
	sender,
	teams,
}: {
	pick: Pick;
	sender: number;
	teams: WireTeam[];
}) => (
	<Rich
		template={pick.originalTid === sender ? T.pickOwn : T.pickFrom}
		values={pickValues(pick, teams)}
	/>
);

const assetNode = (asset: Asset, sender: number, teams: WireTeam[]) =>
	"pid" in asset ? (
		<PlayerName asset={asset} />
	) : (
		<PickName pick={asset} sender={sender} teams={teams} />
	);

// "A, B and C", with the joining words from the catalog
const Series = ({ items }: { items: ReactNode[] }) => {
	if (items.length < 2) {
		return <>{items[0]}</>;
	}
	const rest = items.slice(0, -1).map((item, i) => (
		<Fragment key={i}>
			{i > 0 ? ", " : null}
			{item}
		</Fragment>
	));
	return <Rich template={T.series} values={{ rest, last: items.at(-1) }} />;
};

const sideOf = (story: Story, tid: number | undefined) =>
	story.wire?.trade?.find((side) => side.tid === tid);

const senderOf = (story: Story, side: Side) =>
	story.wire?.trade?.find((other) => other.tid !== side.tid)?.tid ?? side.tid;

const gets = (story: Story, side: Side, teams: WireTeam[]) => (
	<Series
		items={side.assets.map((asset) =>
			assetNode(asset, senderOf(story, side), teams),
		)}
	/>
);

const playerLede = (
	story: Story,
	teams: WireTeam[],
	buyer: Side,
	seller: Side,
) => (
	<Rich
		template={choose(T.lede, seedOf(story))}
		values={{
			buyer: nick(teams, buyer.tid),
			seller: nick(teams, seller.tid),
			player: gets(story, buyer, teams),
			return: gets(story, seller, teams),
		}}
	/>
);

const picksLede = (story: Story, teams: WireTeam[], a: Side, b: Side) => (
	<Rich
		template={choose(T.ledePicksOnly, seedOf(story))}
		values={{
			teamA: nick(teams, a.tid),
			teamB: nick(teams, b.tid),
			aGets: gets(story, a, teams),
			bGets: gets(story, b, teams),
		}}
	/>
);

type DealProps = { story: Story; teams: WireTeam[] };

const ledeOf = ({ story, teams }: DealProps, first: Side, second: Side) => {
	const buyer = story.p?.name ? sideOf(story, subjectTid(story)) : undefined;
	if (!buyer) {
		return picksLede(story, teams, first, second);
	}
	const seller = buyer === first ? second : first;
	return playerLede(story, teams, buyer, seller);
};

// The deal in one sentence, who got whom and for what, with the names and picks in bold
export const TradeLede = (props: DealProps) => {
	const [first, second] = props.story.wire?.trade ?? [];
	return first && second ? (
		<p className="news-trade-lede">{ledeOf(props, first, second)}</p>
	) : null;
};

const shortPick = (pick: Pick, sender: number, teams: WireTeam[]) =>
	fill(pick.originalTid === sender ? T.pickShort : T.pickShortFrom, {
		...pickValues(pick, teams),
		team: teams[pick.originalTid]?.abbrev ?? "",
	});

const SheetItem = ({
	asset,
	sender,
	teams,
}: {
	asset: Asset;
	sender: number;
	teams: WireTeam[];
}) =>
	"pid" in asset ? (
		<li>
			<a href={playerUrl(asset.pid)}>{asset.name}</a>
			{asset.pos ? <span className="news-trade-pos">{asset.pos}</span> : null}
		</li>
	) : (
		<li>{shortPick(asset, sender, teams)}</li>
	);

const SideTitle = ({ team }: { team: WireTeam | undefined }) => (
	<p className="news-trade-team">
		{team ? (
			<TeamMark team={{ ...team, color: team.colors[0] }} size="sm" />
		) : null}
		{fill(T.sideTitle, { team: team?.name ?? "" })}
	</p>
);

const SheetSide = ({ story, side, teams }: DealProps & { side: Side }) => {
	const sender = senderOf(story, side);
	return (
		<div className="news-trade-side">
			<SideTitle team={teams[side.tid]} />
			<ul>
				{side.assets.map((asset, i) => (
					<SheetItem key={i} asset={asset} sender={sender} teams={teams} />
				))}
			</ul>
		</div>
	);
};

// What each team took home, side by side, so the terms scan at a glance under the sentence
export const TradeSheet = ({ story, teams }: DealProps) => (
	<div className="news-trade-sheet">
		{story.wire?.trade?.map((side) => (
			<SheetSide key={side.tid} story={story} side={side} teams={teams} />
		))}
	</div>
);
