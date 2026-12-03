import { copy, fill } from "../../copy.ts";
import { countText } from "../../../common/countText.ts";
import { navigateLeague } from "../../util/links.ts";
import { useState } from "react";
import { getCols } from "../../util/getCols.ts";
import { RATING_GROUPS, rangeLabel } from "@fne/football";
import {
	Table,
	EmptyState,
	EntityHeader,
	Page,
	Panel,
	StateMark,
	Tabs,
	usePages,
	useColumnSort,
	type Column,
	Text,
} from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { TeamFilterSelect, teamSlug } from "../../components/TeamSelect.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { RoleCell, UNKNOWN_POT_TITLE } from "../../components/ScoutedRange.tsx";
import {
	POSITION_TABS,
	playersAt,
	type PositionTab,
	type RatedPlayer,
	type RatingsView,
} from "./model.ts";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { EMPTY } from "../../components/domain/empty.ts";

const PAGE_SIZE = 50;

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

const RatingsTable = ({
	view,
	pos,
}: {
	view: RatingsView;
	pos: PositionTab;
}) => {
	const { userTid } = useLocal(["userTid"]);
	const cols = columns(pos, view.starterOvrs);
	const { sort, rows } = useColumnSort(playersAt(view, pos), cols, {
		key: "ovr",
		dir: "desc",
	});
	const { shown, pager } = usePages(rows, PAGE_SIZE);
	return (
		<>
			<Table
				columns={cols}
				rows={shown}
				rowKey={(p) => p.pid}
				isSubject={(p) => p.tid === userTid}
				sort={sort}
				dense
				hideEmptyColumns
				empty={EMPTY.players}
			/>
			{pager}
		</>
	);
};

// Every scouted rating in the league as a range, one position at a time so each table shows the attributes that decide it
const PlayerRatings = (view: RatingsView) => {
	useTitleBar({
		title: copy.playerRatings.pageTitle,
		hideBar: true,
		jumpTo: true,
		jumpToSeason: view.season,
		dropdown: {
			fields: [
				{
					key: "team",
					options: {
						type: "teams",
						all: true,
						remainingPlayoffTeams: true,
						watch: true,
					},
					value: view.team,
				},
				{ key: "season", options: { type: "seasons" }, value: view.season },
			],
			view: "playerRatings",
		},
	});
	const { challengeNoRatings } = useLocal(["challengeNoRatings"]);
	const [pos, setPos] = useState<PositionTab>("all");
	return (
		<Page>
			<EntityHeader
				context={fill(copy.players.shared.seasonContext, {
					season: view.season,
				})}
				title={copy.playerRatings.title}
				details={[copy.playerRatings.details]}
				actions={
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
				}
				tabs={
					<Tabs
						items={POSITION_TABS.map((id) => ({ id, label: tabLabel(id) }))}
						value={pos}
						onChange={setPos}
						label={copy.terms.position.label}
					/>
				}
			/>
			<Panel
				title={pos === "all" ? copy.players.shared.allPositions : pos}
				flush
			>
				{challengeNoRatings ? (
					<EmptyState>{copy.playerRatings.hidden}</EmptyState>
				) : (
					<RatingsTable key={pos} view={view} pos={pos} />
				)}
			</Panel>
		</Page>
	);
};

export default PlayerRatings;
