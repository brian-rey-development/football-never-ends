import type { MouseEvent } from "react";
import {
	ButtonLink,
	Cluster,
	Menu,
	StateMark,
	TeamMark,
	type Column,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { relativeTime } from "../../util/relativeTime.ts";
import { leagueMenu, type Busy } from "./actions.ts";
import {
	difficultyLabel,
	markOf,
	seasonsPlayed,
	teamName,
	type League,
} from "./model.ts";

export type Ctx = { busy: number | undefined; setBusy: Busy };

// The link keeps its href while loading, because the router reads it after React has re-rendered. Repeat clicks are stopped instead
const openLeague = (l: League, ctx: Ctx) => (e: MouseEvent) => {
	if (ctx.busy !== undefined) {
		e.preventDefault();
		return;
	}
	ctx.setBusy(l.lid);
};

const LeagueName = ({ l, ctx }: { l: League; ctx: Ctx }) => (
	<Cluster gap="sm" nowrap>
		<TeamMark team={markOf(l)} size="lg" />
		<a href={`/l/${l.lid}`} onClick={openLeague(l, ctx)}>
			{l.name}
		</a>
		{l.starred ? (
			<StateMark icon="starFilled" label={copy.dashboard.starred} />
		) : null}
	</Cluster>
);

const LastPlayed = ({ l }: { l: League }) =>
	l.lastPlayed ? (
		<span title={l.lastPlayed.toLocaleString()}>
			{relativeTime(l.lastPlayed)}
		</span>
	) : null;

const LeagueActions = ({ l, ctx }: { l: League; ctx: Ctx }) => (
	<Cluster gap="xs" nowrap>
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

export const leagueColumns = (ctx: Ctx): Column<League>[] => [
	{
		key: "league",
		label: copy.dashboard.columns.league,
		align: "left",
		fill: true,
		cell: (l) => <LeagueName l={l} ctx={ctx} />,
	},
	{
		key: "team",
		label: copy.terms.team.label,
		align: "left",
		cell: teamName,
	},
	{
		key: "phase",
		label: copy.terms.phase.label,
		align: "left",
		cell: (l) => l.phaseText,
	},
	{
		key: "seasons",
		label: copy.terms.seasons.label,
		cell: seasonsPlayed,
	},
	{
		key: "difficulty",
		label: copy.dashboard.difficulty,
		align: "left",
		cell: difficultyLabel,
	},
	{
		key: "played",
		label: copy.dashboard.columns.lastPlayed,
		align: "left",
		cell: (l) => <LastPlayed l={l} />,
	},
	{
		key: "actions",
		label: copy.dashboard.columns.actions,
		cell: (l) => <LeagueActions l={l} ctx={ctx} />,
	},
];
