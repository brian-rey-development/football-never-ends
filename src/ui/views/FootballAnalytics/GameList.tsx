import type { FootballAnalytics, GameRow, GamesTabData } from "@fne/football";
import { Panel, type Column } from "@fne/ui";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { teamUrl } from "./format.ts";
import { gameUrl, percent } from "./gamesModel.ts";
import { copy, fill } from "../../copy.ts";

const TEXT = copy.footballAnalytics.games;

const wpColumn = (
	key: "avgWp" | "low" | "high" | "swing",
	text: { label: string; tip: string },
): Column<GameRow> => ({
	key,
	label: text.label,
	tip: text.tip,
	sortValue: (row) => row[key],
	cell: (row) => percent(row[key]),
});

const C = TEXT.columns;

const columns = (data: FootballAnalytics): Column<GameRow>[] => [
	{
		key: "week",
		label: copy.terms.week.label,
		align: "left",
		ascendingFirst: true,
		sortValue: (row) => row.week,
		cell: (row) => (
			<a href={gameUrl(data, row.gid)}>
				{fill(TEXT.weekLink, { week: row.week })}
			</a>
		),
	},
	{
		key: "opp",
		label: copy.terms.opponent.label,
		align: "left",
		fill: true,
		cell: (row) => (
			<>
				{`${row.home ? TEXT.home : TEXT.away} `}
				<a href={teamUrl("games", row.opponent, data.season)}>
					{row.opponent.region}
				</a>
			</>
		),
	},
	{
		key: "result",
		label: copy.terms.result.label,
		align: "left",
		sortValue: (row) => row.ownPts - row.oppPts,
		cell: (row) =>
			fill(TEXT.resultScore, { result: row.result, score: row.score }),
	},
	wpColumn("avgWp", { label: C.avg, tip: C.avgTip }),
	wpColumn("low", { label: C.low, tip: C.lowTip }),
	wpColumn("high", { label: C.high, tip: C.highTip }),
	wpColumn("swing", { label: C.swing, tip: C.swingTip }),
];

// Every regular season game with how its win probability moved, sortable to find the closest calls and the biggest swings
export const GameList = ({
	data,
	tab,
}: {
	data: FootballAnalytics;
	tab: GamesTabData;
}) => {
	const table = useLeagueTable({
		name: "analytics-games",
		columns: columns(data),
		rows: tab.games,
		rowKey: (row) => row.gid,
		isSubject: (row) => row.gid === tab.game?.row.gid,
		initialSort: { key: "week", dir: "asc" },
	});
	return (
		<Panel
			title={TEXT.regularSeasonGames}
			sub={fill(TEXT.count, { count: tab.games.length })}
			flush
		>
			{table.body}
		</Panel>
	);
};
