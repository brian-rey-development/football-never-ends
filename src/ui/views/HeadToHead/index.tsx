import { signed } from "@fne/kernel";
import { copy, fill } from "../../copy.ts";
import { TeamCell } from "../../components/Cells.tsx";
import { navigateLeague, teamSlug } from "../../util/links.ts";
import {
	ExplorerLayout,
	Table,
	Panel,
	Segmented,
	TeamMark,
	trendOf,
	useColumnSort,
	type Column,
	type DetailPair,
	Text,
	type Trend,
} from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { SEASON_TYPES } from "../PlayerStats/model.ts";
import {
	gamesOf,
	marginOf,
	summaryItems,
	teamName,
	type H2HView,
	type Matchup,
} from "./model.ts";
import { EMPTY } from "../../components/domain/empty.ts";

type Route = { slug: string; season: H2HView["season"]; type: H2HView["type"] };

const ALL_SEASONS = [
	{ value: "all" as const, label: copy.terms.allSeasons.label },
];

const goTo = ({ slug, season, type }: Route) =>
	navigateLeague(["head2head", slug, season, type]);

const toneOf = (trend: Trend) => (trend === "neutral" ? undefined : trend);

const MarginCell = ({ t }: { t: Parameters<typeof marginOf>[0] }) => {
	const margin = marginOf(t);
	return <Text tone={toneOf(trendOf(margin))}>{signed(margin, 1)}</Text>;
};

const playoffColumns = (view: H2HView): Column<Matchup>[] =>
	view.type === "regularSeason"
		? []
		: [
				{
					key: "series",
					label: copy.headToHead.columns.series,
					tip: copy.headToHead.columns.seriesTip,
					sortValue: (t) => t.seriesWon - t.seriesLost,
					cell: (t) => `${t.seriesWon}-${t.seriesLost}`,
					total: `${view.totals.seriesWon}-${view.totals.seriesLost}`,
				},
				{
					key: "finals",
					label: copy.league.shared.finals,
					tip: copy.headToHead.columns.finalsTip,
					cell: (t) => `${t.finalsWon}-${t.finalsLost}`,
					total: `${view.totals.finalsWon}-${view.totals.finalsLost}`,
				},
			];

const columns = (view: H2HView): Column<Matchup>[] => [
	{
		key: "team",
		label: copy.terms.opponent.label,
		align: "left",
		sortValue: (t) => teamName(t),
		ascendingFirst: true,
		cell: (t) => (
			<TeamCell
				tid={t.tid}
				name={{ text: teamName(t) }}
				season={view.season === "all" ? undefined : view.season}
			/>
		),
		total: copy.headToHead.total,
	},
	{
		key: "gp",
		label: copy.terms.games.label,
		sortValue: (t) => gamesOf(t),
		cell: gamesOf,
		total: gamesOf(view.totals),
	},
	{
		key: "record",
		label: copy.terms.record.label,
		sortValue: (t) => t.winp,
		cell: (t) => (
			<>
				{helpers.formatRecord(t)}
				<Text tone="sub">{helpers.roundWinp(t.winp)}</Text>
			</>
		),
		total: helpers.formatRecord(view.totals),
	},
	{
		key: "pts",
		label: copy.headToHead.columns.points,
		cell: (t) => `${t.pts}-${t.oppPts}`,
		total: `${view.totals.pts}-${view.totals.oppPts}`,
	},
	{
		key: "margin",
		label: copy.headToHead.columns.margin,
		sortValue: (t) => marginOf(t),
		cell: (t) => <MarginCell t={t} />,
		total: <MarginCell t={view.totals} />,
	},
	...playoffColumns(view),
];

const factsOf = (view: H2HView): DetailPair[] =>
	summaryItems(view).map((item) => ({
		label: item.label,
		value:
			item.value === copy.league.shared.noneYet || !item.note ? (
				item.value
			) : (
				<>
					{item.value} <Text tone="muted">{item.note}</Text>
				</>
			),
	}));

// Explorer: how one team has done against every other, so rivalries and soft spots in the schedule stand out
const HeadToHead = (view: H2HView) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const info = teamInfoCache[view.tid];
	const cols = columns(view);
	const { sort, rows } = useColumnSort(
		view.teams,
		cols,
		{ key: "gp", dir: "desc" },
		"opponents",
	);
	const route: Route = {
		slug: teamSlug(view.tid),
		season: view.season,
		type: view.type,
	};
	return (
		<ExplorerLayout
			header={{
				title: copy.headToHead.title,
				context: `${info ? `${info.region} ${info.name}` : ""} / ${
					view.season === "all"
						? copy.headToHead.context.allSeasons
						: view.season
				}`,
				media: <TeamMark team={markOfInfo(info)} size="lg" />,
				facts: factsOf(view),
				actions: (
					<>
						<TeamSelect
							value={view.tid}
							onChange={(_, slug) => goTo({ ...route, slug })}
						/>
						<SeasonSelect
							value={view.season}
							extra={ALL_SEASONS}
							onChange={(season) => goTo({ ...route, season })}
						/>
						<Segmented
							label={copy.terms.games.label}
							items={SEASON_TYPES}
							value={view.type}
							onChange={(type) => goTo({ ...route, type })}
						/>
					</>
				),
			}}
		>
			<Panel
				title={copy.headToHead.opponents}
				sub={fill(copy.headToHead.count, { count: rows.length })}
				flush
			>
				<Table
					columns={cols}
					rows={rows}
					rowKey={(t) => t.tid}
					sort={sort}
					empty={EMPTY.gamesYet}
				/>
			</Panel>
		</ExplorerLayout>
	);
};

export default HeadToHead;
