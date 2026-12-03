import useTitleBar from "../../hooks/useTitleBar.tsx";
import { countText } from "../../../common/countText.ts";
import { GAME_NAME } from "../../../common/constants.ts";
import { useState, type MouseEvent } from "react";
import { BrandWordmark } from "../../components/Brand.tsx";
import {
	ButtonLink,
	Cluster,
	EmptyState,
	Menu,
	Page,
	Pairs,
	Panel,
	Segmented,
	StateMark,
	TeamMark,
	type DetailPair,
} from "@fne/ui";
import { relativeTime } from "../../util/relativeTime.ts";
import { leagueMenu, type Busy } from "./actions.ts";
import {
	difficultyLabel,
	markOf,
	seasonsPlayed,
	sortLeagues,
	starredFirst,
	teamName,
	type League,
	type SortKey,
} from "./model.ts";
import type { View } from "@fne/contract";
import { copy, fill } from "../../copy.ts";

type Ctx = { busy: number | undefined; setBusy: Busy };

const SORTS: { id: SortKey; label: string }[] = [
	{ id: "lastPlayed", label: copy.dashboard.sorts.lastPlayed },
	{ id: "league", label: copy.dashboard.sorts.name },
	{ id: "created", label: copy.dashboard.sorts.newest },
];

// The link keeps its href while loading, because the router reads it after React has re-rendered. Repeat clicks are stopped instead
const openLeague = (l: League, ctx: Ctx) => (e: MouseEvent) => {
	if (ctx.busy !== undefined) {
		e.preventDefault();
		return;
	}
	ctx.setBusy(l.lid);
};

const factsOf = (l: League): DetailPair[] =>
	[
		{ label: copy.terms.team.label, value: teamName(l) },
		{ label: copy.terms.phase.label, value: l.phaseText },
		{ label: copy.terms.seasons.label, value: seasonsPlayed(l) },
		{ label: copy.dashboard.difficulty, value: difficultyLabel(l) },
	].filter((pair) => pair.value !== undefined && pair.value !== "");

const LeagueActions = ({ l, ctx }: { l: League; ctx: Ctx }) => (
	<Cluster gap="xs">
		<ButtonLink
			variant="primary"
			href={`/l/${l.lid}`}
			aria-disabled={ctx.busy !== undefined}
			onClick={openLeague(l, ctx)}
		>
			{ctx.busy === l.lid ? copy.dashboard.loading : copy.dashboard.play}
		</ButtonLink>
		<Menu
			label={fill(copy.dashboard.actionsFor, { name: l.name })}
			items={leagueMenu(l, ctx.setBusy, ctx.busy !== undefined)}
		/>
	</Cluster>
);

const LeagueRow = ({ l, ctx }: { l: League; ctx: Ctx }) => (
	<li className="ds-league">
		<TeamMark team={markOf(l)} size="lg" />
		<div className="ds-league-main">
			<div className="ds-league-name">
				<a href={`/l/${l.lid}`} onClick={openLeague(l, ctx)}>
					{l.name}
				</a>
				{l.starred ? (
					<StateMark icon="starFilled" label={copy.dashboard.starred} />
				) : null}
			</div>
			<div className="ds-league-meta">
				<Pairs rows={factsOf(l)} />
			</div>
		</div>
		{l.lastPlayed ? (
			<span className="ds-league-when" title={l.lastPlayed.toLocaleString()}>
				{fill(copy.dashboard.played, { when: relativeTime(l.lastPlayed) })}
			</span>
		) : (
			<span />
		)}
		<LeagueActions l={l} ctx={ctx} />
	</li>
);

const HEADER_ACTIONS = (
	<>
		<ButtonLink href="/exhibition">{copy.dashboard.exhibition}</ButtonLink>
		<ButtonLink variant="primary" href="/new_league">
			{copy.dashboard.newLeague}
		</ButtonLink>
	</>
);

const LeagueList = ({ rows, ctx }: { rows: League[]; ctx: Ctx }) =>
	rows.length === 0 ? (
		<EmptyState>{copy.dashboard.empty}</EmptyState>
	) : (
		<ul className="ds-league-list">
			{rows.map((l) => (
				<LeagueRow key={l.lid} l={l} ctx={ctx} />
			))}
		</ul>
	);

// Every saved league, last played first, so returning to the current one is a single click
const Dashboard = ({ leagues }: View<"dashboard">) => {
	useTitleBar();
	const [busy, setBusy] = useState<number | undefined>();
	const [sortKey, setSortKey] = useState<SortKey>("lastPlayed");
	const rows = starredFirst(sortLeagues(leagues, sortKey));
	return (
		<Page narrow>
			<header className="ds-home-head">
				<h1 className="ds-sr-only">{GAME_NAME}</h1>
				<BrandWordmark />
				<Cluster gap="xs">{HEADER_ACTIONS}</Cluster>
			</header>
			<Panel
				title={copy.dashboard.title}
				meta={countText(leagues.length, copy.gameShared.units.league)}
				actions={
					leagues.length > 1 ? (
						<Segmented
							label={copy.dashboard.sortLabel}
							items={SORTS}
							value={sortKey}
							onChange={setSortKey}
						/>
					) : null
				}
				flush
			>
				<LeagueList rows={rows} ctx={{ busy, setBusy }} />
			</Panel>
		</Page>
	);
};

export default Dashboard;
