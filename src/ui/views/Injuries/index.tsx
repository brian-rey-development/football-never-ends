import { copy, fill } from "../../copy.ts";
import { PlayerCell, TeamCell } from "../../components/Cells.tsx";
import { navigateLeague } from "../../util/links.ts";
import { PLAYER } from "../../../common/constants.ts";
import { rangeOf } from "../../util/gradeText.ts";
import {
	ExplorerLayout,
	FilterBar,
	Meter,
	Panel,
	Text,
	type Column,
} from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { TeamFilterSelect, teamSlug } from "../../components/TeamSelect.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { useNameSearch } from "../../components/leagueTable/filters.tsx";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { type TeamInfo } from "../../util/teamMark.ts";
import {
	isCurrent,
	playerName,
	scopeText,
	summaryFacts,
	type Injured,
	type InjuriesView,
	type Scope,
	rangeMid,
} from "./model.ts";

const CURRENT = [{ value: "current" as const, label: copy.injuries.rightNow }];

const goTo = (slug: string, season: Scope) =>
	navigateLeague(["injuries", slug, season]);

// The worker only records a cost when the injury took ratings away, and only tells the owning team
const costText = (p: Injured) => {
	if (p.ovrDrop === undefined) {
		return "";
	}
	return p.potDrop
		? fill(copy.injuries.cost, { ovr: p.ovrDrop, pot: p.potDrop })
		: fill(copy.injuries.costAbility, { ovr: p.ovrDrop });
};

const playerCell = (p: Injured) => (
	<PlayerCell
		pid={p.pid}
		name={playerName(p)}
		sub={[
			p.hof
				? fill(copy.injuries.playerSub, { pos: p.ratings.pos })
				: p.ratings.pos,
		]}
	/>
);

const injuryCell = (p: Injured) => (
	<>
		{p.type}
		<Text tone="sub">
			{[
				helpers.upperCaseFirstLetter(p.severity ?? ""),
				p.playingThrough ? copy.injuries.playingThrough : "",
			]
				.filter(Boolean)
				.join(", ")}
		</Text>
	</>
);

type Ctx = {
	teams: readonly TeamInfo[];
	userTid: number;
	showRatings: (p: Injured) => boolean;
};

const originalGames = (p: Injured) => p.injuries.at(-1)?.games;

const remainingCell = (p: Injured, ctx: Ctx) => {
	const total = originalGames(p);
	if (total === undefined || total < p.games) {
		return "";
	}
	return (
		<>
			<Meter
				value={p.games}
				domain={[0, total]}
				tone={p.stats.tid === ctx.userTid ? "accent" : "grey"}
			/>
			{fill(copy.injuries.remainingOf, { left: p.games, total })}
		</>
	);
};

const remainingColumn = (ctx: Ctx): Column<Injured> => ({
	key: "remaining",
	...copy.injuries.columns.remaining,
	align: "left",
	cell: (p) => remainingCell(p, ctx),
});

const columns = (current: boolean, ctx: Ctx): Column<Injured>[] => [
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		sortValue: (p) => p.lastName,
		ascendingFirst: true,
		cell: playerCell,
	},
	{
		key: "team",
		label: copy.terms.team.label,
		align: "left",
		sortValue: (p) => p.stats.abbrev,
		ascendingFirst: true,
		cell: (p) => {
			const info = ctx.teams[p.stats.tid];
			return (
				<TeamCell
					tid={p.stats.tid}
					name={{ text: info ? info.region : p.stats.abbrev }}
				/>
			);
		},
	},
	{
		key: "age",
		label: copy.terms.age.label,
		sortValue: (p) => p.age,
		ascendingFirst: true,
		cell: (p) => p.age,
	},
	{
		key: "ovr",
		label: copy.terms.ability.label,
		sortValue: (p) => rangeMid(p.ratings.ovrRange),
		cell: (p) => (ctx.showRatings(p) ? rangeOf(p.ratings.ovrRange) : ""),
	},
	{
		key: "injury",
		label: copy.players.shared.injury,
		align: "left",
		sortValue: (p) => p.type,
		ascendingFirst: true,
		cell: injuryCell,
	},
	{
		key: "games",
		label: current ? copy.injuries.columns.gamesOut : copy.terms.games.label,
		sortValue: (p) => p.games,
		cell: (p) => p.games,
	},
	...(current ? [remainingColumn(ctx)] : []),
	{
		key: "ovrDrop",
		label: copy.injuries.columns.ratingCost,
		tip: copy.players.shared.dropTip,
		sortValue: (p) => p.ovrDrop,
		cell: costText,
	},
	{
		key: "stats",
		label: copy.terms.season.label,
		align: "left",
		wrap: true,
		cell: (p) => p.stats.keyStats,
	},
];

// Who is out across the league and for how long, with the user's own players tinted, so an opponent's missing starters are as easy to find as your own
const Injuries = (view: InjuriesView) => {
	const { teamInfoCache, userTid, season, challengeNoRatings } = useLocal([
		"teamInfoCache",
		"userTid",
		"season",
		"challengeNoRatings",
	]);
	const ctx: Ctx = {
		teams: teamInfoCache,
		userTid,
		showRatings: (p) => !challengeNoRatings || p.tid === PLAYER.RETIRED,
	};
	const current = isCurrent(view.season);
	const search = useNameSearch(
		view.injuries,
		playerName,
		copy.leagueTable.findPlayer,
	);
	const table = useLeagueTable({
		name: "injuries",
		columns: columns(current, ctx),
		rows: search.rows,
		rowKey: (p) => `${p.pid}-${p.type}-${p.games}`,
		isSubject: (p) => p.stats.tid === userTid,
		initialSort: { key: "games", dir: "desc" },
		resetKey: `${search.query}-${view.team}-${view.season}`,
		hideEmptyColumns: true,
		empty: copy.injuries.empty,
	});
	return (
		<ExplorerLayout
			header={{
				title: copy.injuries.title,
				context: scopeText(view.season, season),
				facts: summaryFacts(view.injuries, view.season, userTid),
				actions: (
					<>
						<TeamFilterSelect
							value={view.team}
							onChange={(slug) => goTo(slug, view.season)}
						/>
						<SeasonSelect
							value={view.season}
							extra={CURRENT}
							onChange={(next) => goTo(teamSlug(view.team), next)}
						/>
					</>
				),
			}}
			filters={<FilterBar search={search.search} />}
		>
			<Panel
				title={current ? copy.injuries.outNow : copy.injuries.everyInjury}
				sub={fill(
					current ? copy.injuries.outCount : copy.injuries.injuryCount,
					{ count: search.rows.length },
				)}
				flush
			>
				{table.body}
			</Panel>
		</ExplorerLayout>
	);
};

export default Injuries;
