import type { View } from "@fne/contract";
import {
	ExplorerLayout,
	FilterBar,
	Panel,
	TextLink,
	VisuallyHidden,
	type Column,
} from "@fne/ui";
import { countText } from "../../common/countText.ts";
import { useNameSearch } from "../components/leagueTable/filters.tsx";
import { useLeagueTable } from "../components/leagueTable/useLeagueTable.tsx";
import { PlayerCell, TeamCell } from "../components/Cells.tsx";
import { EMPTY } from "../components/domain/empty.ts";
import { copy, fill } from "../copy.ts";
import { helpers } from "../util/helpers.ts";

type Row = View<"allStarHistory">["allAllStars"][number];
type Chosen = NonNullable<Row["mvp"]>;

const overtimeSuffix = (overtimes: number) => {
	const text = helpers.overtimeText(overtimes, undefined);
	return text === "" ? "" : ` (${text})`;
};

const points = (score: number, shootout?: number) =>
	shootout === undefined ? String(score) : `${score} (${shootout})`;

const ResultCell = ({ row }: { row: Row }) => {
	const { gid, overtimes, score, sPts, teamNames } = row;
	if (gid === undefined || overtimes === undefined || score === undefined) {
		return copy.allStarHistory.noResult;
	}
	const winner = score[0] >= score[1] ? 0 : 1;
	const loser = winner === 0 ? 1 : 0;
	return (
		<>
			<a href={helpers.leagueUrl(["game_log", "special", row.season, gid])}>
				{teamNames[winner]} {points(score[winner], sPts?.[winner])},{" "}
				{teamNames[loser]} {points(score[loser], sPts?.[loser])}
			</a>
			{overtimeSuffix(overtimes)}
		</>
	);
};

const PickCell = ({
	pick,
	season,
}: {
	pick: Chosen | undefined;
	season: number;
}) =>
	pick ? (
		<PlayerCell
			pid={pick.pid}
			name={pick.name}
			sub={[
				pick.count > 1
					? fill(copy.allStarHistory.times, { count: pick.count })
					: undefined,
			]}
			detail={<TeamCell tid={pick.tid} name="abbrev" season={season} />}
		/>
	) : null;

const pickColumn = (
	key: string,
	label: string,
	pickOf: (row: Row) => Chosen | undefined,
	tip?: string,
): Column<Row> => ({
	key,
	label,
	tip,
	align: "left",
	ascendingFirst: true,
	sortValue: (row) => pickOf(row)?.name,
	cell: (row) => <PickCell pick={pickOf(row)} season={row.season} />,
});

const columns: Column<Row>[] = [
	{
		key: "season",
		...copy.terms.season,
		align: "left",
		sortValue: (row) => row.season,
		cell: (row) => row.season,
	},
	{
		key: "result",
		...copy.terms.result,
		align: "left",
		fill: true,
		cell: (row) => <ResultCell row={row} />,
	},
	pickColumn("captain1", copy.allStarHistory.captain1, (row) => row.captain1),
	pickColumn("captain2", copy.allStarHistory.captain2, (row) => row.captain2),
	pickColumn(
		"mvp",
		copy.allStarHistory.mvp,
		(row) => row.mvp,
		copy.allStarHistory.mvpDesc,
	),
	{
		key: "teams",
		label: <VisuallyHidden>{copy.allStarHistory.teams}</VisuallyHidden>,
		cell: (row) => (
			<TextLink href={helpers.leagueUrl(["all_star", "teams", row.season])}>
				{copy.allStarHistory.viewTeams}
			</TextLink>
		),
	},
];

const namesOf = (row: Row) =>
	[
		row.captain1,
		row.captain2,
		row.mvp,
		...row.teamNames.map((name) => ({ name })),
	]
		.map((pick) => pick?.name ?? "")
		.join(" ");

const AllStarHistory = ({ allAllStars }: View<"allStarHistory">) => {
	const search = useNameSearch(
		allAllStars,
		namesOf,
		copy.leagueTable.findPlayer,
	);
	const table = useLeagueTable({
		name: "all-star-history",
		columns,
		rows: search.rows,
		rowKey: (row) => row.season,
		initialSort: { key: "season", dir: "desc" },
		resetKey: search.query,
		empty: EMPTY.seasonsYet,
	});
	return (
		<ExplorerLayout
			header={{ title: copy.allStarHistory.title }}
			filters={<FilterBar search={search.search} />}
		>
			<Panel
				title={copy.allStarHistory.games}
				sub={countText(search.rows.length, copy.allStarHistory.noun)}
				flush
			>
				{table.body}
			</Panel>
		</ExplorerLayout>
	);
};

export default AllStarHistory;
