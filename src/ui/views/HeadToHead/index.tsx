import { signed } from "@fne/kernel";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { dropdownOptions } from "../../hooks/useDropdownOptions.tsx";
import { copy, fill } from "../../copy.ts";
import { TeamCell } from "../../components/Cells.tsx";
import { navigateLeague, teamSlug } from "../../util/links.ts";
import {
	Table,
	EntityHeader,
	Page,
	Panel,
	Segmented,
	StatGrid,
	TREND_CLASS,
	TeamMark,
	trendOf,
	useColumnSort,
	type Column,
	Text,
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

const MarginCell = ({ t }: { t: Parameters<typeof marginOf>[0] }) => {
	const margin = marginOf(t);
	return (
		<span className={TREND_CLASS[trendOf(margin)]}>{signed(margin, 1)}</span>
	);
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

// How one team has done against every other, so rivalries and soft spots in the schedule stand out
const HeadToHead = (view: H2HView) => {
	useTitleBar({
		title: copy.headToHeadAll.title,
		dropdown: {
			fields: [
				{ key: "team", options: { type: "teams" }, value: view.tid },
				{
					key: "season",
					options: { type: "seasons", all: true },
					value: view.season,
				},
				{
					key: "type",
					options: dropdownOptions.playoffsCombined,
					value: view.type,
				},
			],
			view: "headToHead",
		},
		hideBar: true,
	});
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	const info = teamInfoCache[view.tid];
	const cols = columns(view);
	const { sort, rows } = useColumnSort(view.teams, cols, {
		key: "gp",
		dir: "desc",
	});
	const route: Route = {
		slug: teamSlug(view.tid),
		season: view.season,
		type: view.type,
	};
	return (
		<Page>
			<EntityHeader
				media={<TeamMark team={markOfInfo(info)} size="xl" />}
				context={
					view.season === "all"
						? copy.headToHead.context.allSeasons
						: fill(copy.headToHead.context.season, { season: view.season })
				}
				title={info ? `${info.region} ${info.name}` : ""}
				actions={
					<>
						<Segmented
							label={copy.terms.games.label}
							items={SEASON_TYPES}
							value={view.type}
							onChange={(type) => goTo({ ...route, type })}
						/>
						<SeasonSelect
							value={view.season}
							extra={ALL_SEASONS}
							onChange={(season) => goTo({ ...route, season })}
						/>
						<TeamSelect
							value={view.tid}
							onChange={(_, slug) => goTo({ ...route, slug })}
						/>
					</>
				}
				summary={<StatGrid items={summaryItems(view)} size="sm" />}
			/>
			<Panel title={copy.headToHead.opponents} flush>
				<Table
					columns={cols}
					rows={rows}
					rowKey={(t) => t.tid}
					sort={sort}
					empty={EMPTY.gamesYet}
				/>
			</Panel>
		</Page>
	);
};

export default HeadToHead;
