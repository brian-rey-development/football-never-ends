import { copy, fill } from "../../copy.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { navigateLeague } from "../../util/links.ts";
import { getCol } from "../../util/getCols.ts";
import type { View } from "@fne/contract";
import {
	ButtonLink,
	Table,
	EmptyState,
	Grid,
	Metric,
	OverviewLayout,
	Panel,
	type Column,
	Text,
} from "@fne/ui";
import { countText } from "../../../common/countText.ts";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import {
	awardRows,
	factsOf,
	figuresOf,
	slotRows,
	statsLine,
	notableFirst,
	type AwardRow,
	type Figure,
	type Retired,
	type SlotRow,
	type SummaryView,
	type TeamAward,
	type Winner,
} from "./model.ts";

const goTo = (season: number) => navigateLeague(["history", season]);

const RETIRED_PAGE = 15;
const SOURCE_ORDER = "order";

const WinnerCell = ({ p }: { p: Winner | undefined }) =>
	p ? (
		<PlayerCell pid={p.pid} name={p.name} sub={[p.pos, p.stats.abbrev]} />
	) : (
		<Text tone="muted">{copy.history.noWinner}</Text>
	);

const awardColumns: Column<AwardRow>[] = [
	{
		key: "award",
		label: copy.history.columns.award,
		align: "left",
		cell: (row) => (
			<>
				{row.award.name}
				{row.playoffs ? (
					<Text tone="sub">{copy.terms.playoffs.label}</Text>
				) : null}
			</>
		),
	},
	{
		key: "winner",
		label: copy.history.columns.winner,
		align: "left",
		cell: (row) => <WinnerCell p={row.award.winner} />,
	},
	{
		key: "stats",
		label: copy.terms.season.label,
		align: "left",
		wrap: true,
		cell: (row) =>
			row.award.winner ? statsLine(row.award.winner, row.award.showStats) : "",
	},
];

const teamLabel = (i: number, count: number) =>
	count === 1
		? copy.terms.team.label
		: fill(copy.history.teamNth, { ordinal: helpers.ordinal(i + 1) });

const slotColumns = (award: TeamAward): Column<SlotRow>[] => [
	{
		key: "pos",
		label: copy.terms.pos.label,
		align: "left",
		cell: (row) => row.pos,
	},
	...award.winner.map((_, i) => ({
		key: `team${i}`,
		label: teamLabel(i, award.winner.length),
		align: "left" as const,
		cell: (row: SlotRow) => <WinnerCell p={row.picks[i]} />,
	})),
];

const retiredColumns = (view: SummaryView): Column<Retired>[] => [
	{
		key: "player",
		label: copy.terms.player.label,
		align: "left",
		fill: true,
		ascendingFirst: true,
		sortValue: (p) => p.name,
		cell: (p) => (
			<PlayerCell
				pid={p.pid}
				name={p.name}
				sub={[
					p.pos,
					p.t?.abbrev,
					p.hof ? copy.league.shared.hallOfFame : undefined,
				]}
			/>
		),
	},
	{
		key: "age",
		...copy.terms.age,
		ascendingFirst: true,
		sortValue: (p) => p.age,
		cell: (p) => p.age,
	},
	{
		key: "stat",
		label: getCol(`stat:${view.retiredStat}`).title,
		tip: getCol(`stat:${view.retiredStat}`).desc,
		sortValue: (p) => p.stat,
		cell: (p) =>
			p.stat === undefined ? "" : helpers.roundStat(p.stat, view.retiredStat),
	},
];

const FigureMetric = ({ figure }: { figure: Figure }) => (
	<Metric
		label={figure.label}
		value={
			<>
				{figure.value}
				{figure.note ? <Text tone="sub">{figure.note}</Text> : null}
			</>
		}
	/>
);

const AwardsPanel = ({
	view,
	userTid,
}: {
	view: SummaryView;
	userTid: number;
}) => {
	const rows = awardRows(view);
	return (
		<Panel
			title={copy.history.awards}
			sub={countText(rows.length, copy.league.shared.nouns.award)}
			flush
		>
			<Table
				columns={awardColumns}
				rows={rows}
				rowKey={(row) => row.key}
				isSubject={(row) => row.award.winner?.stats.tid === userTid}
				dense
			/>
		</Panel>
	);
};

// Hundreds of fringe players retire every offseason, so the careers that mattered come first and the rest wait behind the next page
const RetiredPanel = ({
	view,
	userTid,
}: {
	view: SummaryView;
	userTid: number;
}) => {
	const table = useLeagueTable({
		name: "history-retired",
		columns: retiredColumns(view),
		rows: notableFirst(view),
		rowKey: (p) => p.pid,
		isSubject: (p) => p.t?.tid === userTid,
		initialSort: { key: SOURCE_ORDER, dir: "desc" },
		pageSize: RETIRED_PAGE,
		empty: copy.history.nobodyRetired,
	});
	return (
		<Panel
			title={copy.history.retiredPlayers}
			sub={countText(
				view.retiredPlayers.length,
				copy.league.shared.nouns.player,
			)}
			flush
		>
			{table.body}
		</Panel>
	);
};

const TeamAwardPanel = ({
	award,
	userTid,
}: {
	award: TeamAward;
	userTid: number;
}) => (
	<Panel title={award.name} span={6} flush>
		<Table
			columns={slotColumns(award)}
			rows={slotRows(award)}
			rowKey={(row) => row.key}
			isSubject={(row) => row.picks.some((p) => p?.stats.tid === userTid)}
			dense
			empty={copy.history.notChosen}
		/>
	</Panel>
);

const AllLeague = ({
	view,
	userTid,
}: {
	view: SummaryView;
	userTid: number;
}) => (
	<Grid>
		{view.awards.teamAwards.map((award) => (
			<TeamAwardPanel key={award.name} award={award} userTid={userTid} />
		))}
	</Grid>
);

// Before the first playoffs end the worker points at the season before the league began, which the picker cannot show
const SeasonPicker = ({ season }: { season: number }) => {
	const { startingSeason } = useLocal(["startingSeason"]);
	return season < startingSeason ? null : (
		<SeasonSelect value={season} onChange={(s) => goTo(s)} />
	);
};

const NoSeason = () => (
	<Panel>
		<EmptyState>{copy.history.noSeasonFinished}</EmptyState>
	</Panel>
);

const headerOf = (view: SummaryView) => ({
	title: copy.history.summaryTitle,
	context: fill(copy.league.shared.seasonOf, { season: view.season }),
	facts: factsOf(view),
	actions: (
		<>
			<SeasonPicker season={view.season} />
			<ButtonLink href={helpers.leagueUrl(["playoffs", view.season])}>
				{copy.history.playoffBracket}
			</ButtonLink>
		</>
	),
});

// How a finished season ended, the champion and the finals first, then the awards, all-league teams and retirements, the page a GM opens after the playoffs
const History = (view: View<"history">) => {
	const { userTid } = useLocal(["userTid"]);
	const done = view.invalidSeason ? undefined : view;
	return (
		<OverviewLayout
			header={done ? headerOf(done) : { title: copy.history.summaryTitle }}
			figures={
				done
					? figuresOf(done).map((figure) => (
							<FigureMetric key={figure.key} figure={figure} />
						))
					: null
			}
			main={done ? <AwardsPanel view={done} userTid={userTid} /> : <NoSeason />}
			side={done ? <RetiredPanel view={done} userTid={userTid} /> : null}
		>
			{done ? <AllLeague view={done} userTid={userTid} /> : null}
		</OverviewLayout>
	);
};

export default History;
