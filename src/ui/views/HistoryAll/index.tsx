import { copy } from "../../copy.ts";
import { countText } from "../../../common/countText.ts";
import { teamUrl } from "../../util/links.ts";
import { PlayerCell } from "../../components/Cells.tsx";
import {
	ExplorerLayout,
	FilterBar,
	Panel,
	TeamLabel,
	type Column,
	Text,
} from "@fne/ui";
import { useNameSearch } from "../../components/leagueTable/filters.tsx";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import type { TeamInfo } from "../../util/teamMark.ts";
import {
	awardWinner,
	finalistName,
	finalistNote,
	summaryPairs,
	winnerNote,
	type Finalist,
	type HistoryView,
	type SeasonRow,
} from "./model.ts";
import { EMPTY } from "../../components/domain/empty.ts";

const FinalistCell = ({
	t,
	season,
	teams,
	showCount,
}: {
	t: Finalist | undefined;
	season: number;
	teams: readonly TeamInfo[];
	showCount: boolean;
}) => {
	if (!t) {
		return null;
	}
	if (t.missing) {
		return <>{t.region}</>;
	}
	return (
		<>
			<TeamLabel
				team={{
					abbrev: t.abbrev ?? "",
					imgURL: t.imgURL,
					imgURLSmall: t.imgURLSmall,
					color: teams[t.tid]?.colors?.[0],
				}}
				name={finalistName(t)}
				href={teamUrl("roster", t.tid, season)}
			/>
			<Text tone="sub">{finalistNote(t, showCount)}</Text>
		</>
	);
};

const awardColumn = (
	award: HistoryView["awards"][number],
): Column<SeasonRow> => ({
	key: award.shortName,
	label: award.shortName,
	name: award.name,
	tip: award.name,
	align: "left",
	cell: (row) => {
		const w = awardWinner(row, award.shortName);
		return w ? (
			<PlayerCell pid={w.pid} name={w.name} sub={[winnerNote(w)]} />
		) : null;
	},
});

const finalistColumn = (
	key: "champ" | "runnerUp",
	label: string,
	teams: readonly TeamInfo[],
): Column<SeasonRow> => ({
	key,
	label,
	align: "left",
	ascendingFirst: true,
	sortValue: (row) => (row[key] ? finalistName(row[key]) : undefined),
	cell: (row) => (
		<FinalistCell
			t={row[key]}
			season={row.season}
			teams={teams}
			showCount={key === "runnerUp"}
		/>
	),
});

const columns = (
	view: HistoryView,
	teams: readonly TeamInfo[],
): Column<SeasonRow>[] => [
	{
		key: "season",
		label: copy.terms.season.label,
		align: "left",
		sortValue: (row) => row.season,
		cell: (row) =>
			row.champ ? (
				<a href={helpers.leagueUrl(["history", row.season])}>{row.season}</a>
			) : (
				row.season
			),
	},
	finalistColumn("champ", copy.league.shared.champion, teams),
	{
		key: "titles",
		label: copy.historyAll.titles,
		tip: copy.historyAll.titlesTip,
		sortValue: (row) => row.champ?.count,
		cell: (row) => row.champ?.count,
	},
	finalistColumn("runnerUp", copy.historyAll.runnerUp, teams),
	...view.awards.map(awardColumn),
];

const teamNames = (row: SeasonRow) =>
	[row.champ, row.runnerUp].map((t) => (t ? finalistName(t) : "")).join(" ");

// Every season on one row, champion first with the titles it had won by then, then the awards, so dynasties and repeat winners show down each column
const HistoryAll = (view: HistoryView) => {
	const { userTid, teamInfoCache } = useLocal(["userTid", "teamInfoCache"]);
	const search = useNameSearch(
		view.seasons,
		teamNames,
		copy.leagueTable.findTeam,
	);
	const table = useLeagueTable({
		name: "history-all",
		columns: columns(view, teamInfoCache),
		rows: search.rows,
		rowKey: (row) => row.season,
		isSubject: (row) => row.champ?.tid === userTid,
		initialSort: { key: "season", dir: "desc" },
		resetKey: search.query,
		configurable: true,
		empty: EMPTY.seasonsYet,
	});
	const played = view.seasons.some((row) => row.champ);
	return (
		<ExplorerLayout
			header={{
				title: copy.historyAll.title,
				facts: played ? summaryPairs(view.seasons, userTid) : undefined,
			}}
			filters={<FilterBar search={search.search}>{table.control}</FilterBar>}
		>
			<Panel
				title={copy.terms.seasons.label}
				sub={countText(search.rows.length, copy.league.shared.nouns.season)}
				flush
			>
				{table.body}
			</Panel>
		</ExplorerLayout>
	);
};

export default HistoryAll;
