import { copy, fill } from "../../copy.ts";
import { countText } from "../../../common/countText.ts";
import { navigateLeague } from "../../util/links.ts";
import { useMemo } from "react";
import { getCols } from "../../util/getCols.ts";
import { RATING_GROUPS, rangeLabel } from "@fne/football";
import {
	EmptyState,
	ExplorerLayout,
	FilterBar,
	Panel,
	StateMark,
	Tabs,
	Text,
	useViewState,
	type Column,
} from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { TeamFilterSelect, teamSlug } from "../../components/TeamSelect.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { useNameSearch } from "../../components/leagueTable/filters.tsx";
import { withLeagueAverage } from "../../components/leagueTable/averages.ts";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { RoleCell, UNKNOWN_POT_TITLE } from "../../components/ScoutedRange.tsx";
import {
	POSITION_TABS,
	playersAt,
	type PositionTab,
	type RatedPlayer,
	type RatingsView,
} from "./model.ts";

const goTo = (slug: string, season: number) =>
	navigateLeague(["player_ratings", slug, season]);

const PlayerCell = ({ p, pos }: { p: RatedPlayer; pos: PositionTab }) => (
	<>
		<a href={helpers.leagueUrl(["player", p.pid])}>{p.name}</a>
		{p.watch ? (
			<StateMark icon="starFilled" label={copy.players.shared.onWatchlist} />
		) : null}
		<Text tone="sub">
			{[
				pos === "all" ? p.pos : undefined,
				p.abbrev,
				p.hof ? copy.players.shared.hallOfFame : undefined,
				p.injury.gamesRemaining > 0
					? fill(copy.players.shared.out, {
							games: countText(
								p.injury.gamesRemaining,
								copy.players.shared.units.game,
							),
						})
					: undefined,
			]
				.filter(Boolean)
				.join(", ")}
		</Text>
	</>
);

const attrColumns = (pos: PositionTab): Column<RatedPlayer>[] =>
	(RATING_GROUPS[pos] ?? []).flatMap(([group, keys]) =>
		keys.map((key) => {
			const col = getCols([`rating:${key}`])[0]!;
			return {
				key,
				label: col.title,
				tip: fill(copy.playerRatings.attrTip, {
					group,
					desc: col.desc?.toLowerCase() ?? key,
				}),
				sortValue: (p: RatedPlayer) => p.attrs[key]?.est,
				cell: (p: RatedPlayer) => rangeLabel(p.attrs[key]!),
			};
		}),
	);

const strengthsText = (p: RatedPlayer) =>
	p.strengths
		.map(
			({ key, range }) =>
				`${getCols([`rating:${key}`])[0]!.title} ${rangeLabel(range)}`,
		)
		.join(", ");

const productionCell = (p: RatedPlayer) =>
	p.gp > 0 ? (
		<>
			{p.production || copy.playerRatings.noProduction}
			<Text tone="sub">{countText(p.gp, copy.players.shared.units.game)}</Text>
		</>
	) : (
		""
	);

// The all-positions list has no shared attributes, so it shows what each player does best and what he produced
const overviewColumns: Column<RatedPlayer>[] = [
	{
		key: "strengths",
		label: copy.playerRatings.columns.bestRatings,
		tip: copy.playerRatings.columns.bestRatingsTip,
		align: "left",
		cell: strengthsText,
	},
	{
		key: "gp",
		label: copy.playerRatings.columns.thisSeason,
		align: "left",
		wrap: true,
		sortValue: (p) => p.gp,
		cell: productionCell,
	},
];

const columns = (
	pos: PositionTab,
	starterOvrs: RatingsView["starterOvrs"],
): Column<RatedPlayer>[] => [
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		ascendingFirst: true,
		sortValue: (p) => p.name,
		cell: (p) => <PlayerCell p={p} pos={pos} />,
	},
	{
		key: "age",
		label: copy.terms.age.label,
		ascendingFirst: true,
		sortValue: (p) => p.age,
		cell: (p) => p.age,
	},
	{
		key: "ovr",
		label: copy.terms.currentRole.label,
		tip: copy.players.shared.abilityTip,
		align: "left",
		sortValue: (p) => p.ovr?.est,
		cell: (p) => <RoleCell range={p.ovr} starterOvr={starterOvrs[p.pos]} />,
	},
	{
		key: "pot",
		label: copy.terms.potentialRole.label,
		sortValue: (p) => p.pot?.est,
		cell: (p) => (
			<RoleCell
				range={p.pot}
				starterOvr={starterOvrs[p.pos]}
				unknownTip={UNKNOWN_POT_TITLE}
			/>
		),
	},
	...(pos === "all" ? overviewColumns : attrColumns(pos)),
];

const tabLabel = (pos: PositionTab) =>
	pos === "all" ? copy.playerRatings.all : pos;

// Ability and potential are graded against each position's own starters, so across positions their mean says nothing
const AVERAGE_SKIPPED_ALL = new Set(["ovr", "pot"]);

const averageOf =
	(pos: PositionTab) => (col: Column<RatedPlayer>, mean: number) =>
		pos === "all" && AVERAGE_SKIPPED_ALL.has(col.key)
			? ""
			: String(Math.round(mean));

type ScreenProps = {
	view: RatingsView;
	pos: PositionTab;
	setPos: (pos: PositionTab) => void;
};

const Screen = ({ view, pos, setPos }: ScreenProps) => {
	const { challengeNoRatings, userTid } = useLocal([
		"challengeNoRatings",
		"userTid",
	]);
	const players = useMemo(() => playersAt(view, pos), [view, pos]);
	const search = useNameSearch(
		players,
		(p) => p.name,
		copy.leagueTable.findPlayer,
	);
	const table = useLeagueTable({
		name: `player-ratings-${pos}`,
		columns: withLeagueAverage(
			columns(pos, view.starterOvrs),
			players,
			averageOf(pos),
		),
		rows: search.rows,
		rowKey: (p) => p.pid,
		isSubject: (p) => p.tid === userTid,
		initialSort: { key: "ovr", dir: "desc" },
		resetKey: search.query,
		rank: true,
		hideEmptyColumns: true,
		empty: copy.playerRatings.empty,
	});
	return (
		<ExplorerLayout
			header={{
				title: copy.playerRatings.title,
				context: fill(copy.players.shared.seasonContext, {
					season: view.season,
				}),
				meta: copy.playerRatings.details,
				actions: (
					<>
						<TeamFilterSelect
							value={view.team}
							onChange={(slug) => goTo(slug, view.season)}
						/>
						<SeasonSelect
							value={view.season}
							onChange={(season) => goTo(teamSlug(view.team), season)}
						/>
					</>
				),
				tabs: (
					<Tabs
						items={POSITION_TABS.map((id) => ({ id, label: tabLabel(id) }))}
						value={pos}
						onChange={setPos}
						label={copy.terms.position.label}
					/>
				),
			}}
			filters={<FilterBar search={search.search} />}
		>
			<Panel
				title={pos === "all" ? copy.players.shared.allPositions : pos}
				sub={fill(copy.leagueTable.playerCount, { count: search.rows.length })}
				flush
			>
				{challengeNoRatings ? (
					<EmptyState>{copy.playerRatings.hidden}</EmptyState>
				) : (
					table.body
				)}
			</Panel>
		</ExplorerLayout>
	);
};

// Every scouted rating in the league as a range, one position at a time so each table shows the attributes that decide it
const PlayerRatings = (view: RatingsView) => {
	const [pos, setPos] = useViewState<PositionTab>("pos", "all");
	return <Screen key={pos} view={view} pos={pos} setPos={setPos} />;
};

export default PlayerRatings;
