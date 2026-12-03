import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy, fill } from "../../copy.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import { navigateLeague } from "../../util/links.ts";
import { getCol } from "../../util/getCols.ts";
import type { View } from "@fne/contract";
import {
	ButtonLink,
	Table,
	EmptyState,
	EntityHeader,
	Grid,
	Page,
	Panel,
	StatGrid,
	usePages,
	type Column,
	Text,
} from "@fne/ui";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import {
	awardRows,
	slotRows,
	statsLine,
	summaryItems,
	type AwardRow,
	notableFirst,
	type Retired,
	type SlotRow,
	type SummaryView,
	type TeamAward,
	type Winner,
} from "./model.ts";

const goTo = (season: number) => navigateLeague(["history", season]);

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
		cell: (p) => (
			<>
				<a href={helpers.leagueUrl(["player", p.pid])}>{p.name}</a>
				{p.hof ? <Text tone="sub">{copy.league.shared.hallOfFame}</Text> : null}
			</>
		),
	},
	{
		key: "pos",
		label: copy.terms.pos.label,
		align: "left",
		cell: (p) => p.pos,
	},
	{ key: "age", ...copy.terms.age, cell: (p) => p.age },
	{
		key: "team",
		label: copy.history.columns.lastTeam,
		align: "left",
		cell: (p) => p.t?.abbrev,
	},
	{
		key: "stat",
		label: getCol(`stat:${view.retiredStat}`).title,
		tip: getCol(`stat:${view.retiredStat}`).desc,
		cell: (p) =>
			p.stat === undefined ? "" : helpers.roundStat(p.stat, view.retiredStat),
	},
];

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

const RETIRED_PAGE = 15;

// Hundreds of fringe players retire every offseason, so the careers that mattered come first and the rest wait behind the next page
const RetiredPanel = ({
	view,
	userTid,
}: {
	view: SummaryView;
	userTid: number;
}) => {
	const { shown, pager } = usePages(notableFirst(view), RETIRED_PAGE);
	return (
		<Panel title={copy.history.retiredPlayers} span={12} flush>
			<Table
				columns={retiredColumns(view)}
				rows={shown}
				rowKey={(p) => p.pid}
				isSubject={(p) => p.t?.tid === userTid}
				dense
				empty={copy.history.nobodyRetired}
			/>
			{pager}
		</Panel>
	);
};

const Summary = (view: SummaryView) => {
	const { userTid } = useLocal(["userTid"]);
	return (
		<Grid>
			<Panel title={copy.history.awards} span={12} flush>
				<Table
					columns={awardColumns}
					rows={awardRows(view)}
					rowKey={(row) => row.key}
					isSubject={(row) => row.award.winner?.stats.tid === userTid}
					dense
				/>
			</Panel>
			{view.awards.teamAwards.map((award) => (
				<TeamAwardPanel key={award.name} award={award} userTid={userTid} />
			))}
			<RetiredPanel view={view} userTid={userTid} />
		</Grid>
	);
};

// Before the first playoffs end the worker points at the season before the league began, which the picker cannot show
const SeasonPicker = ({ season }: { season: number }) => {
	const { startingSeason } = useLocal(["startingSeason"]);
	return season < startingSeason ? null : (
		<SeasonSelect value={season} onChange={(s) => goTo(s)} />
	);
};

// The awards, all-league teams and retirements of one finished season, the page a GM opens after the playoffs
const History = (view: View<"history">) => {
	useTitleBar({
		title: copy.history.summaryTitle,
		hideBar: true,
		jumpTo: true,
		jumpToSeason: view.season,
		dropdown: {
			fields: [
				{
					key: "season",
					options: { type: "seasons", completedOnly: true },
					value: view.season,
				},
			],
			view: "history",
		},
	});
	return (
		<Page>
			<EntityHeader
				context={view.invalidSeason ? undefined : copy.history.summaryTitle}
				title={
					view.invalidSeason
						? copy.history.summaryTitle
						: fill(copy.league.shared.seasonOf, { season: view.season })
				}
				actions={
					<>
						{view.invalidSeason ? null : (
							<ButtonLink href={helpers.leagueUrl(["playoffs", view.season])}>
								{copy.history.playoffBracket}
							</ButtonLink>
						)}
						<SeasonPicker season={view.season} />
					</>
				}
				summary={
					view.invalidSeason ? undefined : (
						<StatGrid items={summaryItems(view)} size="sm" />
					)
				}
			/>
			{view.invalidSeason ? (
				<Panel>
					<EmptyState>{copy.history.noSeasonFinished}</EmptyState>
				</Panel>
			) : (
				<Summary {...view} />
			)}
		</Page>
	);
};

export default History;
